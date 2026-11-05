import type { RunStatus } from "@/lib/pipeline/types"

/** True while a run is staging, directing, or generating (it has not settled yet). */
export function isRunInFlight(
  run: { status: RunStatus } | null | undefined
): boolean {
  return (
    run?.status === "waiting" ||
    run?.status === "directing" ||
    run?.status === "generating"
  )
}
