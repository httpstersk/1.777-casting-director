import { readFile } from "node:fs/promises"

import {
  type AtlasChiselResponse,
  assetRef,
  type Images2PosedRGBDResponse,
  type PinholeCamera,
  type PosedImages2SplatsResponse,
  type PosedRGBAsset,
  type PosedRGBDAsset,
  type Splats2MeshResponse,
  type TaskAsset,
  type WorldLabsClient,
} from "@worldlabsai/client"

import {
  MAX_PERSISTED_MEDIA_BYTES,
  MAX_UPLOAD_BYTES,
  WORLD_MESH_TARGET_FACES,
  WORLD_MESH_TEXTURE_SIZE,
  MEDIA_MIME_BY_EXTENSION,
  MediaCategory,
  WORLD_FRAME_HEIGHT,
  WORLD_FRAME_WIDTH,
} from "../constants"
import { detectExtensionFromBytes } from "../media-security"
import {
  persistGeneratedMedia,
  resolveSafeGeneratedFilePath,
} from "../media-storage"
import type {
  WorldSourceCamera,
  WorldStatusResponse,
  WorldView,
} from "../types"
import {
  getWorldLabsClient,
  toWorldStageError,
  WorldStageError,
} from "./atlas-client"
import {
  assertDistinctPositions,
  buildCircleLookBackRig,
  buildCircleStepInRig,
  buildLookBackRig,
  buildStepInRig,
  type Intrinsics,
  measureBands,
  measureSubject,
  type RigCamera,
  scaleIntrinsics,
  type SourceCamera,
  toViewerCamera,
} from "./camera-rig"
import { decodeDepthExr } from "./depth"
import { encodeDepthSet } from "./png"
import { reprojectDepth } from "./reproject"

const DOWNLOAD_TIMEOUT_MS = 180_000

/** Binary glTF files start with the ASCII bytes `glTF`. */
const GLB_MAGIC = [0x67, 0x6c, 0x54, 0x46]

/** SPZ files are gzip streams. */
const GZIP_MAGIC = [0x1f, 0x8b]

/** Options shared by every stage call. */
interface StageOptions {
  abortSignal?: AbortSignal
  threadId?: string
}

/** A generated view as Atlas returned it: image, camera, and depth. */
type AtlasFrame = PosedRGBAsset

interface PoseFrame {
  camera: PinholeCamera
  depthAsset: TaskAsset
  imageAsset: TaskAsset
}

function assetInput(asset: TaskAsset): TaskAsset {
  if (asset.assetId) return { assetId: asset.assetId }
  if (asset.url) return { url: asset.url }
  throw new WorldStageError("Atlas returned an asset with no id or URL.", 502)
}

function readAtlasError(error: { message?: string | null }): string {
  return error.message?.slice(0, 300) || "Atlas reported that the task failed."
}

async function getOperation(
  atlas: WorldLabsClient,
  operationId: string,
  signal?: AbortSignal
) {
  try {
    return await atlas.operations.get(operationId, { signal })
  } catch (error) {
    throw toWorldStageError(error)
  }
}

/** Reads the response of an operation a later stage builds on. It must be done and successful. */
async function readDoneResponse<TResponse>(
  atlas: WorldLabsClient,
  operationId: string,
  label: string,
  signal?: AbortSignal
): Promise<TResponse> {
  const operation = await getOperation(atlas, operationId, signal)
  if (!operation.done) {
    throw new WorldStageError(`The ${label} step has not finished yet.`, 409)
  }
  if (operation.error) {
    throw new WorldStageError(
      `The ${label} step failed: ${readAtlasError(operation.error)}`,
      409
    )
  }
  if (!operation.response) {
    throw new WorldStageError(`The ${label} step returned no result.`, 502)
  }
  return operation.response as TResponse
}

async function loadPoseFrame(
  atlas: WorldLabsClient,
  poseOperationId: string,
  signal?: AbortSignal
): Promise<PoseFrame> {
  const response = await readDoneResponse<Images2PosedRGBDResponse>(
    atlas,
    poseOperationId,
    "pose",
    signal
  )
  const frame = response.frames?.[0]
  if (!frame) throw new WorldStageError("Atlas returned no posed frame.", 502)
  return {
    camera: frame.camera,
    depthAsset: frame.depth.depthAsset,
    imageAsset: frame.imageAsset,
  }
}

function toSourceCamera(camera: PinholeCamera): SourceCamera {
  const { extrinsics, intrinsics } = camera
  return {
    coordinateSystem: extrinsics.coordinateSystem,
    intrinsics: scaleIntrinsics(
      intrinsics,
      WORLD_FRAME_WIDTH,
      WORLD_FRAME_HEIGHT
    ),
    position: extrinsics.position,
    quaternion: extrinsics.quaternion,
  }
}

function toPosedRGBD(frame: {
  camera: PinholeCamera
  depthAsset?: TaskAsset
  imageAsset: TaskAsset
}): PosedRGBDAsset {
  if (!frame.depthAsset) {
    throw new WorldStageError("Atlas returned a view without depth.", 502)
  }
  return {
    camera: frame.camera,
    depth: { depthAsset: assetInput(frame.depthAsset) },
    imageAsset: assetInput(frame.imageAsset),
  }
}

function atlasFrameToPosed(frame: AtlasFrame): PosedRGBDAsset {
  const depth = frame.depth
  return toPosedRGBD({
    camera: frame.camera,
    depthAsset: depth && "depthAsset" in depth ? depth.depthAsset : undefined,
    imageAsset: frame.imageAsset,
  })
}

function toPinholeCamera(
  camera: RigCamera,
  intrinsics: Intrinsics
): PinholeCamera {
  return {
    extrinsics: {
      coordinateSystem: "rub",
      position: camera.position,
      quaternion: camera.quaternion,
    },
    intrinsics,
  }
}

async function readAllBytes(
  response: Response,
  maxBytes: number
): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length"))
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new WorldStageError(
      "An Atlas file is larger than the size limit.",
      502
    )
  }
  const reader = response.body?.getReader()
  if (!reader) throw new WorldStageError("Atlas returned an empty file.", 502)

  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new WorldStageError(
        "An Atlas file is larger than the size limit.",
        502
      )
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

/**
 * Downloads an output file named by an authenticated Atlas response. An asset
 * id gets a fresh read URL (the URL on an operation expires). Only `https:` is
 * fetched, and the size is capped while streaming.
 */
async function downloadAsset(
  atlas: WorldLabsClient,
  asset: TaskAsset,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const url = asset.assetId
    ? (await atlas.assets.createReadUrl(asset.assetId, { signal })).readUrl
    : asset.url
  if (!url || new URL(url).protocol !== "https:") {
    throw new WorldStageError("Atlas returned a file with no https URL.", 502)
  }

  const signals = [AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)]
  if (signal) signals.push(signal)
  const response = await fetch(url, { signal: AbortSignal.any(signals) })
  if (!response.ok) {
    throw new WorldStageError(
      `Downloading an Atlas file failed (HTTP ${response.status}).`,
      502
    )
  }
  if (new URL(response.url || url).protocol !== "https:") {
    throw new WorldStageError("An Atlas file redirected away from https.", 502)
  }
  return readAllBytes(response, MAX_PERSISTED_MEDIA_BYTES)
}

async function readSceneStill(
  reference: string
): Promise<{ bytes: Uint8Array; mimeType: string }> {
  let bytes: Uint8Array
  if (reference.startsWith("data:")) {
    const match = /^data:[^;,]+;base64,([\s\S]+)$/.exec(reference)
    if (!match)
      throw new WorldStageError("The scene still is not a valid image.", 400)
    bytes = new Uint8Array(Buffer.from(match[1] ?? "", "base64"))
  } else if (reference.startsWith("/generated/")) {
    bytes = new Uint8Array(
      await readFile(resolveSafeGeneratedFilePath(reference))
    )
  } else {
    throw new WorldStageError("The scene still must be a local image.", 400)
  }

  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new WorldStageError("The scene still is too large.", 400)
  }
  const extension = detectExtensionFromBytes(bytes)
  if (!extension || extension === "mp4") {
    throw new WorldStageError(
      "The scene still is not a JPEG, PNG, or WebP image.",
      400
    )
  }
  return { bytes, mimeType: MEDIA_MIME_BY_EXTENSION[extension] }
}

/** Options for {@link startWorldPose}. */
export interface StartWorldPoseOptions extends StageOptions {
  idempotencyKey: string
  sceneStillDataUri: string
}

/** Uploads the scene still and has Atlas estimate its camera and depth. Returns the operation id. */
export async function startWorldPose(
  options: StartWorldPoseOptions
): Promise<string> {
  const { abortSignal, idempotencyKey, sceneStillDataUri } = options
  const atlas = getWorldLabsClient()
  const still = await readSceneStill(sceneStillDataUri)

  try {
    const asset = await atlas.assets.upload(
      new Blob([still.bytes as Uint8Array<ArrayBuffer>]),
      {
        displayName: "scene-still",
        mimeType: still.mimeType,
        signal: abortSignal,
      }
    )
    const operation = await atlas.tasks.images2PosedRGBD(
      {
        frames: [{ imageAsset: assetRef(asset) }],
        targetResolution: [WORLD_FRAME_WIDTH, WORLD_FRAME_HEIGHT],
      },
      { idempotencyKey, signal: abortSignal }
    )
    return operation.id
  } catch (error) {
    throw toWorldStageError(error)
  }
}

/** The refined splat when the build made one, else the draft. */
function pickSplat(response: PosedImages2SplatsResponse): TaskAsset | undefined {
  const refined = Object.entries(response.refinedSplats ?? {}).sort(
    ([a], [b]) => Number(b) - Number(a)
  )[0]?.[1]
  return refined ?? response.draftSplat
}

function pngBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/png" })
}

/** Options for {@link startWorldViews}. */
export interface StartWorldViewsOptions extends StageOptions {
  idempotencyKey: string
  /** True sends the scene still to Chisel as a style reference. */
  matchStill: boolean
  poseOperationId: string
  /** Finished-scene caption of the still. */
  prompt: string
}

/**
 * Has Atlas Chisel render the scene from several cameras. The still's depth is
 * the layout: it is reprojected into every camera of a rig derived from that
 * depth, so each camera stands in space the still shows as empty, and Chisel
 * paints the caption onto those shapes. Returns the operation id.
 */
export async function startWorldViews(
  options: StartWorldViewsOptions
): Promise<string> {
  const { abortSignal, idempotencyKey, poseOperationId } = options
  const atlas = getWorldLabsClient()
  const pose = await loadPoseFrame(atlas, poseOperationId, abortSignal)
  const source = toSourceCamera(pose.camera)
  const depth = decodeDepthExr(
    await downloadAsset(atlas, pose.depthAsset, abortSignal)
  )
  const bands = measureBands(depth, source)
  const subject = measureSubject(depth, source)

  const rig: RigCamera[] = subject.isCloseUp
    ? [
        ...buildCircleStepInRig(source, subject),
        ...buildCircleLookBackRig(source, subject),
      ]
    : [...buildStepInRig(source, bands), ...buildLookBackRig(source, bands)]
  const sourceRig: RigCamera = {
    position: source.position,
    quaternion: toViewerCamera(source).quaternion,
  }
  const cameras = [sourceRig, ...rig]
  assertDistinctPositions(cameras)

  const encoded = encodeDepthSet(
    cameras.map((camera) => ({
      data: reprojectDepth(depth, source, camera),
      height: WORLD_FRAME_HEIGHT,
      width: WORLD_FRAME_WIDTH,
    }))
  )

  try {
    const uploads = await Promise.all(
      encoded.frames.map(async (frame, index) => {
        const [logDepth, mask] = await Promise.all([
          atlas.assets.upload(pngBlob(frame.logDepth), {
            displayName: `chisel-depth-${index}`,
            mimeType: "image/png",
            signal: abortSignal,
          }),
          atlas.assets.upload(pngBlob(frame.mask), {
            displayName: `chisel-mask-${index}`,
            mimeType: "image/png",
            signal: abortSignal,
          }),
        ])
        return { logDepth, mask }
      })
    )

    const operation = await atlas.tasks.atlasChisel(
      {
        contextFrames: [],
        enhancePrompt: false,
        prompt: options.prompt,
        returnDepth: true,
        targetFrames: cameras.map((camera, index) => ({
          camera: toPinholeCamera(camera, source.intrinsics),
          depth: {
            logDepthAsset: assetRef(uploads[index]!.logDepth),
            zMax: encoded.zMax,
            zMin: encoded.zMin,
          },
          maskAsset: assetRef(uploads[index]!.mask),
        })),
        ...(options.matchStill
          ? { styleReferenceImageAsset: assetInput(pose.imageAsset) }
          : {}),
      },
      { idempotencyKey, signal: abortSignal }
    )
    return operation.id
  } catch (error) {
    throw toWorldStageError(error)
  }
}

/** Options for {@link startWorldSplats}. */
export interface StartWorldSplatsOptions extends StageOptions {
  excludedViewIds: string[]
  idempotencyKey: string
  refine: boolean
  viewsOperationId: string
}

/** Has Atlas reconstruct a Gaussian splat from the Chisel views the user kept. Returns the operation id. */
export async function startWorldSplats(
  options: StartWorldSplatsOptions
): Promise<string> {
  const { abortSignal, idempotencyKey, refine } = options
  const atlas = getWorldLabsClient()
  const response = await readDoneResponse<AtlasChiselResponse>(
    atlas,
    options.viewsOperationId,
    "views",
    abortSignal
  )

  const excluded = new Set(options.excludedViewIds)
  const posedFrames = (response.frames ?? [])
    .map((frame, index) => ({ frame, id: `v${index}` }))
    .filter((view) => !excluded.has(view.id))
    .map((view) => atlasFrameToPosed(view.frame))
  if (posedFrames.length < 2) {
    throw new WorldStageError("Keep at least two views to build a world.", 400)
  }

  const prompt = response.promptUsed
  try {
    const operation = await atlas.tasks.posedImages2Splats(
      {
        posedFrames,
        refine,
        ...(prompt ? { enhancePrompt: false, prompt } : {}),
      },
      { idempotencyKey, signal: abortSignal }
    )
    return operation.id
  } catch (error) {
    throw toWorldStageError(error)
  }
}

/** Options for {@link startWorldMesh}. */
export interface StartWorldMeshOptions extends StageOptions {
  idempotencyKey: string
  splatOperationId: string
}

/** Has Atlas convert the built splat into a textured GLB mesh. Returns the operation id. */
export async function startWorldMesh(
  options: StartWorldMeshOptions
): Promise<string> {
  const { abortSignal, idempotencyKey } = options
  const atlas = getWorldLabsClient()
  const response = await readDoneResponse<PosedImages2SplatsResponse>(
    atlas,
    options.splatOperationId,
    "build",
    abortSignal
  )
  const splat = pickSplat(response)
  if (!splat) throw new WorldStageError("Atlas returned no splat.", 502)

  try {
    const operation = await atlas.tasks.splats2Mesh(
      {
        splatAsset: assetInput(splat),
        targetFaces: WORLD_MESH_TARGET_FACES,
        textureMode: "image_texture",
        textureSize: WORLD_MESH_TEXTURE_SIZE,
      },
      { idempotencyKey, signal: abortSignal }
    )
    return operation.id
  } catch (error) {
    throw toWorldStageError(error)
  }
}

/** Options for {@link readWorldOperation}. */
export interface ReadWorldOperationOptions extends StageOptions {
  operationId: string
  stage: "mesh" | "pose" | "splats" | "views"
}

/**
 * Reads one Atlas operation. While it runs the answer is `running`. When it
 * is done, the output files are downloaded from the URLs in Atlas's own
 * response and saved under `public/generated/<thread>/08-world/`.
 */
export async function readWorldOperation(
  options: ReadWorldOperationOptions
): Promise<WorldStatusResponse> {
  const { abortSignal, operationId, stage, threadId } = options
  const atlas = getWorldLabsClient()
  const operation = await getOperation(atlas, operationId, abortSignal)

  if (!operation.done) return { status: "running" }
  if (operation.error) {
    return { error: readAtlasError(operation.error), status: "error" }
  }
  if (!operation.response) {
    return { error: "Atlas returned no result.", status: "error" }
  }

  if (stage === "pose") {
    const response = operation.response as unknown as Images2PosedRGBDResponse
    const frame = response.frames?.[0]
    if (!frame)
      return { error: "Atlas returned no posed frame.", status: "error" }
    const sourceCamera: WorldSourceCamera = toViewerCamera(
      toSourceCamera(frame.camera)
    )
    return { sourceCamera, stage, status: "done" }
  }

  if (stage === "views") {
    const response = operation.response as unknown as AtlasChiselResponse
    const frames = response.frames ?? []
    const views = await Promise.all(
      frames.map(
        async (
          frame,
          index
        ): Promise<Pick<WorldView, "id" | "url">> => {
          const bytes = await downloadAsset(
            atlas,
            frame.imageAsset,
            abortSignal
          )
          const extension = detectExtensionFromBytes(bytes)
          if (!extension || extension === "mp4") {
            throw new WorldStageError(
              "Atlas returned a view that is not an image.",
              502
            )
          }
          const url = await persistGeneratedMedia({
            bytes,
            category: MediaCategory.World,
            extension,
            prefix: `view-${index}`,
            threadId,
          })
          return { id: `v${index}`, url }
        }
      )
    )
    if (views.length === 0) {
      return { error: "Atlas returned no views.", status: "error" }
    }
    return { stage, status: "done", views }
  }

  if (stage === "mesh") {
    const response = operation.response as unknown as Splats2MeshResponse
    if (!response.mesh) {
      return { error: "Atlas returned no mesh.", status: "error" }
    }
    const bytes = await downloadAsset(atlas, response.mesh, abortSignal)
    if (!GLB_MAGIC.every((value, index) => bytes[index] === value)) {
      throw new WorldStageError("Atlas returned a mesh that is not a GLB.", 502)
    }
    const meshUrl = await persistGeneratedMedia({
      bytes,
      category: MediaCategory.World,
      extension: "glb",
      mediaType: "model/gltf-binary",
      prefix: "world-mesh",
      threadId,
    })
    return { meshUrl, stage, status: "done" }
  }

  const response = operation.response as unknown as PosedImages2SplatsResponse
  const asset = pickSplat(response)
  if (!asset) return { error: "Atlas returned no splat.", status: "error" }

  const bytes = await downloadAsset(atlas, asset, abortSignal)
  if (!GZIP_MAGIC.every((value, index) => bytes[index] === value)) {
    throw new WorldStageError(
      "Atlas returned a splat in an unknown format.",
      502
    )
  }
  const splatUrl = await persistGeneratedMedia({
    bytes,
    category: MediaCategory.World,
    extension: "spz",
    prefix: "world-splat",
    threadId,
  })
  return { splatUrl, stage, status: "done" }
}
