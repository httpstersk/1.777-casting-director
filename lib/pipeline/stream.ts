import { jsonError } from "@/lib/api/route-helpers"
import { getErrorMessage } from "@/lib/utils"

import type { EmitEvent, PipelineCommonEvent } from "./events"

/** Interval between keep-alive `ping` events while an agent is thinking. */
const HEARTBEAT_INTERVAL_MS = 15_000

/** Maximum NDJSON agent runs in flight at once, capping concurrent paid provider usage. */
const MAX_CONCURRENT_RUNS = 4

let activeRuns = 0

/**
 * Creates a streaming `application/x-ndjson` response. Each emitted event is
 * serialized as a single JSON line. Thrown errors are converted into a terminal
 * `{ type: "error" }` event so the client always receives a clean ending.
 *
 * Links `ReadableStream.cancel()` to an internal `AbortController` combined
 * with `requestSignal` so client disconnects immediately cancel upstream AI /
 * `fal` requests and release the concurrency slot.
 *
 * @param requestSignal - Request abort signal from Next.js `Request.signal`.
 * @param run - Async producer receiving `(emit, signal)` and resolving when finished.
 * @returns A streaming `Response`.
 */
export function createNdjsonResponse<TEvent extends { type: string }>(
  requestSignal: AbortSignal,
  run: (
    emit: EmitEvent<TEvent | PipelineCommonEvent>,
    signal: AbortSignal
  ) => Promise<void>
): Response {
  if (activeRuns >= MAX_CONCURRENT_RUNS) {
    return jsonError(
      429,
      "Too many generation runs in progress. Try again shortly."
    )
  }
  activeRuns += 1
  let slotReleased = false
  const releaseSlot = () => {
    if (slotReleased) return
    slotReleased = true
    activeRuns -= 1
  }

  const encoder = new TextEncoder()
  const streamController = new AbortController()
  const signal = AbortSignal.any([requestSignal, streamController.signal])

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false

      const emit: EmitEvent<TEvent | PipelineCommonEvent> = (event) => {
        if (closed || signal.aborted) return
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        } catch {
          closed = true
        }
      }

      const heartbeat = setInterval(
        () => emit({ type: "ping" }),
        HEARTBEAT_INTERVAL_MS
      )

      try {
        await run(emit, signal)
      } catch (error) {
        if (!signal.aborted) {
          emit({
            message: getErrorMessage(error, "Pipeline run failed."),
            type: "error",
          })
        }
      } finally {
        clearInterval(heartbeat)
        releaseSlot()
        closed = true
        if (!streamController.signal.aborted) {
          try {
            controller.close()
          } catch {
            // Stream already closed by a client disconnect.
          }
        }
      }
    },
    cancel(reason) {
      releaseSlot()
      streamController.abort(reason)
    },
  })

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "X-Accel-Buffering": "no",
    },
  })
}
