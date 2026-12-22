import type { ImageModelId, VideoModelId } from "../constants"
import type { DownloadedMedia } from "./http"
import type {
  ProviderAudioRequest,
  ProviderImageRequest,
  ProviderMeshRequest,
  ProviderVideoRequest,
} from "./requests"

type Input = Record<string, unknown>

/** What a finished remote job hands back to `media.ts`. */
export interface ProviderRun extends DownloadedMedia {
  /** Id that completes a Kling draft at full resolution, when the job produced one. */
  draftId?: string
  endpointId: string
  jobId: string
  requestPayload: unknown
}

/** Options for {@link MediaProviderAdapter.run}. */
export interface RunModelOptions {
  abortSignal?: AbortSignal
  endpointId: string
  input: Input
  kind: "3d" | "audio" | "image" | "video"
  pollIntervalMs?: number
  timeoutMs: number
}

/** Options for {@link MediaProviderAdapter.upload}. */
export interface UploadOptions {
  abortSignal?: AbortSignal
  bytes: Uint8Array
  contentType: string
  fileName?: string
}

/**
 * Everything `media.ts` needs from one remote provider. Adding a provider means
 * writing one adapter and registering it; no caller branches on provider ids.
 */
export interface MediaProviderAdapter {
  /** Body for voice design (`Seed Audio 1.5`). Falls back to fal's schema when omitted. */
  buildAudioInput?(request: ProviderAudioRequest): Input
  /** Body that completes a draft. Absent when the provider has no draft upscale. */
  buildDraftCompletionInput?(draftId: string): Input
  buildImageInput(model: ImageModelId, request: ProviderImageRequest): Input
  /** Body for 3D previz mesh generation. Absent when the provider has no `previzMesh`. */
  buildMeshInput?(request: ProviderMeshRequest): Input
  buildVideoInput(model: VideoModelId, request: ProviderVideoRequest): Input
  /** Turns a `data:` URI into something the provider's models can read; other values pass through. */
  prepareInput(value: string, abortSignal?: AbortSignal): Promise<string>
  /** Submits a job, polls it, cancels on abort, and downloads the output. */
  run(options: RunModelOptions): Promise<ProviderRun>
  /** Uploads bytes to the provider's storage and returns a URL its models can read. */
  upload(options: UploadOptions): Promise<string>
}
