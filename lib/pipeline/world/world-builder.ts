import { readFile } from "node:fs/promises"

import {
  type AtlasGenerateResponse,
  assetRef,
  type Images2PosedRGBDResponse,
  type PinholeCamera,
  type PosedImages2SplatsResponse,
  type PosedRGBAsset,
  type PosedRGBDAsset,
  type TaskAsset,
  type WorldLabsClient,
} from "@worldlabsai/client"

import {
  MAX_PERSISTED_MEDIA_BYTES,
  MAX_UPLOAD_BYTES,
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

const DOWNLOAD_TIMEOUT_MS = 180_000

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

/** Options for {@link startWorldViews}. */
export interface StartWorldViewsOptions extends StageOptions {
  idempotencyKey: string
  poseOperationId: string
  /** Scene brief for round 1. Round 2 reuses the prompt Atlas wrote for round 1. */
  prompt?: string
  round: 1 | 2
  roundOneOperationId?: string
}

/**
 * Has Atlas invent one round of views. The camera rig is derived from the
 * pose's depth map so every camera stands in space the still shows as empty.
 * Returns the operation id.
 */
export async function startWorldViews(
  options: StartWorldViewsOptions
): Promise<string> {
  const { abortSignal, idempotencyKey, poseOperationId, round } = options
  const atlas = getWorldLabsClient()
  const pose = await loadPoseFrame(atlas, poseOperationId, abortSignal)
  const source = toSourceCamera(pose.camera)
  const sourceFrame = toPosedRGBD({
    camera: pose.camera,
    depthAsset: pose.depthAsset,
    imageAsset: pose.imageAsset,
  })
  const depth = decodeDepthExr(
    await downloadAsset(atlas, pose.depthAsset, abortSignal)
  )
  const bands = measureBands(depth, source)
  const subject = measureSubject(depth, source)

  let rig: RigCamera[]
  let contextFrames: PosedRGBDAsset[]
  let prompt: string | null | undefined
  if (round === 1) {
    rig = subject.isCloseUp
      ? buildCircleStepInRig(source, subject)
      : buildStepInRig(source, bands)
    contextFrames = [sourceFrame]
    prompt = options.prompt?.trim() || undefined
  } else {
    if (!options.roundOneOperationId) {
      throw new WorldStageError("Round two needs the round one views.", 400)
    }
    const roundOne = await readDoneResponse<AtlasGenerateResponse>(
      atlas,
      options.roundOneOperationId,
      "first views",
      abortSignal
    )
    rig = subject.isCloseUp
      ? buildCircleLookBackRig(source, subject)
      : buildLookBackRig(source, bands)
    contextFrames = [
      sourceFrame,
      ...(roundOne.frames ?? []).map(atlasFrameToPosed),
    ]
    prompt = roundOne.promptUsed
  }
  assertDistinctPositions(rig)

  try {
    const operation = await atlas.tasks.atlasGenerate(
      {
        contextFrames,
        returnDepth: true,
        targetCameras: rig.map((camera) =>
          toPinholeCamera(camera, source.intrinsics)
        ),
        ...(prompt
          ? round === 1
            ? { prompt }
            : { enhancePrompt: false, prompt }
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
  poseOperationId: string
  refine: boolean
  roundOneOperationId: string
  roundTwoOperationId: string
}

/** Has Atlas reconstruct a Gaussian splat from the still and the views the user kept. Returns the operation id. */
export async function startWorldSplats(
  options: StartWorldSplatsOptions
): Promise<string> {
  const { abortSignal, idempotencyKey, refine } = options
  const atlas = getWorldLabsClient()
  const pose = await loadPoseFrame(atlas, options.poseOperationId, abortSignal)
  const roundOne = await readDoneResponse<AtlasGenerateResponse>(
    atlas,
    options.roundOneOperationId,
    "first views",
    abortSignal
  )
  const roundTwo = await readDoneResponse<AtlasGenerateResponse>(
    atlas,
    options.roundTwoOperationId,
    "second views",
    abortSignal
  )

  const excluded = new Set(options.excludedViewIds)
  const kept = [
    ...(roundOne.frames ?? []).map((frame, index) => ({
      frame,
      id: `r1-${index}`,
    })),
    ...(roundTwo.frames ?? []).map((frame, index) => ({
      frame,
      id: `r2-${index}`,
    })),
  ].filter((view) => !excluded.has(view.id))

  const posedFrames = [
    toPosedRGBD({
      camera: pose.camera,
      depthAsset: pose.depthAsset,
      imageAsset: pose.imageAsset,
    }),
    ...kept.map((view) => atlasFrameToPosed(view.frame)),
  ]
  if (posedFrames.length < 2) {
    throw new WorldStageError("Keep at least one view to build a world.", 400)
  }

  const prompt = roundTwo.promptUsed ?? roundOne.promptUsed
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

/** Options for {@link readWorldOperation}. */
export interface ReadWorldOperationOptions extends StageOptions {
  operationId: string
  round?: 1 | 2
  stage: "pose" | "splats" | "views"
}

/**
 * Reads one Atlas operation. While it runs the answer is `running`. When it
 * is done, the output files are downloaded from the URLs in Atlas's own
 * response and saved under `public/generated/<thread>/08-world/`.
 */
export async function readWorldOperation(
  options: ReadWorldOperationOptions
): Promise<WorldStatusResponse> {
  const { abortSignal, operationId, round, stage, threadId } = options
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
    if (!round) throw new WorldStageError("Views need a round number.", 400)
    const response = operation.response as unknown as AtlasGenerateResponse
    const frames = response.frames ?? []
    const views = await Promise.all(
      frames.map(
        async (
          frame,
          index
        ): Promise<Pick<WorldView, "id" | "round" | "url">> => {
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
            prefix: `view-r${round}-${index}`,
            threadId,
          })
          return { id: `r${round}-${index}`, round, url }
        }
      )
    )
    if (views.length === 0) {
      return { error: "Atlas returned no views.", status: "error" }
    }
    return { stage, status: "done", views }
  }

  const response = operation.response as unknown as PosedImages2SplatsResponse
  const refined = Object.entries(response.refinedSplats ?? {}).sort(
    ([a], [b]) => Number(b) - Number(a)
  )[0]?.[1]
  const asset = refined ?? response.draftSplat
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
