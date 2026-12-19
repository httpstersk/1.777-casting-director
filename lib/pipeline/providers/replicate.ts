import { BURST_VIDEO_POLL_INTERVAL_MS } from "../constants"
import {
  type DownloadedMedia,
  downloadOutput,
  extensionForMediaType,
  parseDataUri,
  readErrorMessage,
  sleep,
} from "./http"
import { requireProviderApiKey } from "./provider-credentials"

/** The only origin the Replicate token is ever sent to. */
export const REPLICATE_ORIGIN = "https://api.replicate.com"

/** Largest data URI passed inline; bigger inputs go through `POST /v1/files`. */
export const REPLICATE_INLINE_DATA_URI_MAX_BYTES = 1_000_000

const MODEL_PATH = /^[\w.-]+\/[\w.-]+$/

interface ReplicatePrediction {
  error?: string | null
  id?: string
  output?: unknown
  status?: "canceled" | "failed" | "processing" | "starting" | "succeeded"
}

function authHeaders(): Record<string, string> {
  return { Authorization: `Bearer ${requireProviderApiKey("replicate")}` }
}

/** Uploads bytes to Replicate's file store and returns the URL models can read. */
export async function uploadToReplicate(options: {
  abortSignal?: AbortSignal
  bytes: Uint8Array
  contentType: string
  fileName?: string
}): Promise<string> {
  const { abortSignal, bytes, contentType } = options
  const form = new FormData()
  form.append(
    "content",
    new Blob([new Uint8Array(bytes)], { type: contentType }),
    options.fileName ?? `input.${extensionForMediaType(contentType)}`
  )
  const response = await fetch(`${REPLICATE_ORIGIN}/v1/files`, {
    body: form,
    headers: authHeaders(),
    method: "POST",
    signal: abortSignal,
  })
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Replicate"))
  }
  const file = (await response.json()) as { urls?: { get?: string } }
  const url = file.urls?.get
  if (!url || new URL(url).origin !== REPLICATE_ORIGIN) {
    throw new Error("Replicate returned an unexpected file URL.")
  }
  return url
}

/** Keeps small data URIs inline, uploads large ones, and passes URLs through. */
export async function prepareReplicateInput(
  value: string,
  abortSignal?: AbortSignal
): Promise<string> {
  const parsed = parseDataUri(value)
  if (!parsed || parsed.bytes.byteLength <= REPLICATE_INLINE_DATA_URI_MAX_BYTES) {
    return value
  }
  return uploadToReplicate({
    abortSignal,
    bytes: parsed.bytes,
    contentType: parsed.mediaType,
  })
}

/** Result of a finished Replicate prediction. */
export interface ReplicateRun extends DownloadedMedia {
  endpointId: string
  predictionId: string
  requestPayload: unknown
}

/** Options for {@link runReplicateModel}. */
export interface RunReplicateModelOptions {
  abortSignal?: AbortSignal
  /** `owner/name` of an official Replicate model. */
  endpointId: string
  input: Record<string, unknown>
  pollIntervalMs?: number
  timeoutMs: number
}

/** Cancels a prediction, ignoring failures (best effort on abort). */
async function cancelPrediction(id: string): Promise<void> {
  await fetch(`${REPLICATE_ORIGIN}/v1/predictions/${encodeURIComponent(id)}/cancel`, {
    headers: authHeaders(),
    method: "POST",
  }).catch(() => undefined)
}

function readOutputUrl(output: unknown): string | undefined {
  if (typeof output === "string") return output
  if (Array.isArray(output)) {
    const first = output.find((item) => typeof item === "string")
    return typeof first === "string" ? first : undefined
  }
  if (output && typeof output === "object") {
    const url = (output as { url?: unknown }).url
    return typeof url === "string" ? url : undefined
  }
  return undefined
}

/**
 * Runs one official Replicate model: submits a prediction, polls it until it
 * settles, cancels it if `abortSignal` aborts, and downloads the first output.
 */
export async function runReplicateModel(
  options: RunReplicateModelOptions
): Promise<ReplicateRun> {
  const { abortSignal, endpointId, input, timeoutMs } = options
  if (!MODEL_PATH.test(endpointId)) {
    throw new Error(`Invalid Replicate model "${endpointId}".`)
  }

  const headers = { ...authHeaders(), "Content-Type": "application/json" }
  const submit = await fetch(
    `${REPLICATE_ORIGIN}/v1/models/${endpointId}/predictions`,
    {
      body: JSON.stringify({ input }),
      headers,
      method: "POST",
      signal: abortSignal,
    }
  )
  if (!submit.ok) throw new Error(await readErrorMessage(submit, "Replicate"))

  const submitted = (await submit.json()) as ReplicatePrediction
  const id = submitted.id
  if (!id || !/^[\w-]+$/.test(id)) {
    throw new Error("Replicate did not return a prediction id.")
  }

  const deadline = Date.now() + timeoutMs
  let prediction = submitted
  try {
    while (prediction.status !== "succeeded") {
      if (prediction.status === "failed" || prediction.status === "canceled") {
        throw new Error(
          prediction.error || `Replicate prediction ${prediction.status}.`
        )
      }
      if (Date.now() >= deadline) {
        throw new Error("Timed out waiting for Replicate.")
      }
      await sleep(
        options.pollIntervalMs ?? BURST_VIDEO_POLL_INTERVAL_MS,
        abortSignal
      )
      const poll = await fetch(`${REPLICATE_ORIGIN}/v1/predictions/${id}`, {
        headers: authHeaders(),
        signal: abortSignal,
      })
      if (!poll.ok) throw new Error(await readErrorMessage(poll, "Replicate"))
      prediction = (await poll.json()) as ReplicatePrediction
    }
  } catch (error) {
    if (abortSignal?.aborted) await cancelPrediction(id)
    throw error
  }

  const outputUrl = readOutputUrl(prediction.output)
  if (!outputUrl) throw new Error("Replicate returned no output.")
  const media = await downloadOutput(outputUrl, abortSignal)

  return {
    ...media,
    endpointId,
    predictionId: id,
    requestPayload: { input, model: endpointId, provider: "replicate" },
  }
}
