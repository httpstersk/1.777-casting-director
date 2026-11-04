import { getErrorMessage } from "@/lib/utils"

import type { EmitEvent, PipelineCommonEvent } from "./events"

/** Interval between keep-alive `ping` events while an agent is thinking. */
const HEARTBEAT_INTERVAL_MS = 15_000

/**
 * Creates a streaming `application/x-ndjson` response. Each emitted event is
 * serialized as a single JSON line. Thrown errors are converted into a terminal
 * `{ type: "error" }` event so the client always receives a clean ending.
 *
 * @param signal - Request abort signal (fires when the client disconnects).
 * @param run - Async producer that emits events and resolves when finished.
 * @returns A streaming `Response`.
 */
export function createNdjsonResponse<TEvent extends { type: string }>(
  signal: AbortSignal,
  run: (emit: EmitEvent<TEvent | PipelineCommonEvent>) => Promise<void>
): Response {
  const encoder = new TextEncoder()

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
        await run(emit)
      } catch (error) {
        if (!signal.aborted) {
          emit({
            message: getErrorMessage(error, "Pipeline run failed."),
            type: "error",
          })
        }
      } finally {
        clearInterval(heartbeat)
        closed = true
        try {
          controller.close()
        } catch {
          // Stream already closed by a client disconnect.
        }
      }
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
