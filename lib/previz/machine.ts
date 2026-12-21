import type { PrevizState } from "@/lib/pipeline/types"

/** Every previz build status. */
export const PREVIZ_STATUSES = [
  "idle",
  "generating",
  "done",
  "error",
] as const satisfies readonly PrevizState["status"][]

/** Which status a previz build may move to next. A rebuild or retry takes `done` and `error` back to `generating`. */
export const PREVIZ_TRANSITIONS = {
  done: ["generating"],
  error: ["generating"],
  generating: ["done", "error"],
  idle: ["generating", "error"],
} as const satisfies Record<
  PrevizState["status"],
  readonly PrevizState["status"][]
>

/** True while previz is laying out the scene or building a mesh. */
export function isPrevizBuilding(
  previz: PrevizState | null | undefined
): boolean {
  return previz?.status === "generating"
}

/** True when previz finished building a layout. */
export function isPrevizDone(previz: PrevizState | null | undefined): boolean {
  return previz?.status === "done"
}

/** True when the saved blocking frame was rendered from the current world revision. */
export function isPrevizSnapshotCurrent(
  previz: PrevizState | null | undefined,
  snapshotKey: string | null
): boolean {
  return Boolean(
    snapshotKey && previz?.snapshotKey === snapshotKey && previz.snapshotUrl
  )
}

/**
 * How a full build ends: it failed if the layout call failed or no layout
 * exists, whatever the meshes did. Built meshes are kept either way.
 */
export function finishPrevizBuild(
  previz: PrevizState,
  layoutError: string | null
): PrevizState {
  const error =
    layoutError ?? (previz.layout ? undefined : "No layout was returned.")
  return { ...previz, error, status: error ? "error" : "done" }
}

/**
 * How a re-block or a single mesh retry ends: it is `done` while a layout
 * exists, even if a new layout call failed (the old layout stays and the error
 * is shown beside it), and `error` when there is no layout at all.
 */
export function finishPrevizLayoutOnly(
  previz: PrevizState,
  layoutError: string | null
): PrevizState {
  return {
    ...previz,
    error: layoutError ?? undefined,
    status: previz.layout ? "done" : "error",
  }
}
