"use client"

import { useAtomValue } from "jotai"
import dynamic from "next/dynamic"
import { memo, useEffect, useMemo, useRef, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import type { PrevizViewportHandle } from "@/components/canvas/previz/previz-types"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  previzAtom,
  effectivePrevizHighFidelityAtom,
  mediaProviderAtom,
  providerCapabilitiesAtom,
  previzSubjectsAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import { PREVIZ_VIEWPORT_HEIGHT } from "@/lib/canvas/layout"
import { CheckIcon, ProceedIcon, RegenerateIcon, ResetIcon } from "@/lib/icons"
import type { PrevizAsset } from "@/lib/pipeline/types"
import { unavailableReason } from "@/lib/pipeline/providers/availability"
import { planPrevizAssets } from "@/lib/previz/layout"
import { hasWorldChanges } from "@/lib/previz/objects"
import { getPrevizSnapshotKey } from "@/lib/previz/snapshot"
import { isPrevizSnapshotCurrent } from "@/lib/previz/machine"
import { cn } from "@/lib/utils"

const PrevizEditor = dynamic(
  () =>
    import("@/components/canvas/previz/previz-editor").then(
      (mod) => mod.PrevizEditor
    ),
  {
    loading: () => (
      <div className="flex h-full w-full items-center justify-center">
        <Spinner label="Loading 3D viewport" size="sm" />
      </div>
    ),
    ssr: false,
  }
)

/** Wait after the last change before a new blocking frame is rendered. */
const SNAPSHOT_DEBOUNCE_MS = 1500
const SNAPSHOT_RETRY_MS = 500
const SNAPSHOT_MAX_RETRIES = 30
const EMPTY_ASSETS: readonly PrevizAsset[] = []

/** Registers one cancellable timer for the snapshot attempt or its next retry. */
function scheduleSnapshotAttempt(
  signal: AbortSignal,
  delay: number,
  attempt: () => void
): void {
  if (signal.aborted) return
  const timer = setTimeout(() => {
    signal.removeEventListener("abort", cancel)
    attempt()
  }, delay)
  const cancel = () => clearTimeout(timer)
  signal.addEventListener("abort", cancel, { once: true })
}

/** Plural-aware "3 meshes". */
function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`
}

/**
 * Step 06 · Previz. A generated 3D world of the scene: the layout agent blocks
 * it from the scene still, a mesh is built for every character and prop, and
 * the user orbits it and moves, turns, and scales anything in it. The blocking
 * frame rendered from it goes to Bursts as an extra reference.
 */
export const PrevizNode = memo(function PrevizNode() {
  const {
    buildPreviz,
    reblockPreviz,
    resetPrevizWorld,
    retryPrevizAsset,
    savePrevizSnapshot,
    setPrevizBlockingCamera,
    setPrevizHighFidelity,
    setPrevizUseInBursts,
    showAllPrevizObjects,
  } = useCanvasActions()

  const previz = useAtomValue(previzAtom)
  const highFidelity = useAtomValue(effectivePrevizHighFidelityAtom)
  const provider = useAtomValue(mediaProviderAtom)
  const canBuildMeshes = useAtomValue(providerCapabilitiesAtom).previzMesh
  const sceneStill = useAtomValue(sceneStillImageAtom)
  const { missingSheets, subjects } = useAtomValue(previzSubjectsAtom)

  const viewportRef = useRef<PrevizViewportHandle>(null)
  const pendingSnapshotKeyRef = useRef<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const isBuilding = previz?.status === "generating"
  const layout = previz?.layout ?? null
  const assets = previz?.assets ?? EMPTY_ASSETS

  const plan = useMemo(
    () => planPrevizAssets(assets, subjects, 0, highFidelity),
    [assets, highFidelity, subjects]
  )
  const subjectsChanged =
    plan.assets.length !== assets.length ||
    plan.assets.some((asset, index) => asset.id !== assets[index]?.id)
  const newMeshCount = plan.toBuild.length
  const canBuild =
    !isBuilding &&
    Boolean(sceneStill) &&
    subjects.length > 0 &&
    missingSheets === 0 &&
    (!layout || newMeshCount > 0 || subjectsChanged)

  const blockingCamera = previz?.blockingCamera ?? layout?.camera ?? null
  const snapshotKey = useMemo(
    () => getPrevizSnapshotKey(previz, highFidelity),
    [highFidelity, previz]
  )
  const isSnapshotCurrent = isPrevizSnapshotCurrent(previz, snapshotKey)
  const isDone = previz?.status === "done"

  // Renders the blocking frame once the world has settled, then uploads it.
  useEffect(() => {
    if (
      !isDone ||
      isDragging ||
      !blockingCamera ||
      !snapshotKey ||
      isSnapshotCurrent ||
      pendingSnapshotKeyRef.current === snapshotKey
    ) {
      return
    }

    const currentSnapshotKey = snapshotKey
    const schedule = new AbortController()
    async function attempt(retries: number) {
      const viewport = viewportRef.current
      if (!viewport || !blockingCamera) return
      if (viewport.isLoading() && retries < SNAPSHOT_MAX_RETRIES) {
        scheduleSnapshotAttempt(
          schedule.signal,
          SNAPSHOT_RETRY_MS,
          () => void attempt(retries + 1)
        )
        return
      }
      pendingSnapshotKeyRef.current = currentSnapshotKey
      try {
        const image = await viewport.snapshot(blockingCamera)
        if (!image || schedule.signal.aborted) return
        await savePrevizSnapshot(image, currentSnapshotKey)
      } finally {
        if (pendingSnapshotKeyRef.current === currentSnapshotKey) {
          pendingSnapshotKeyRef.current = null
        }
      }
    }
    scheduleSnapshotAttempt(
      schedule.signal,
      SNAPSHOT_DEBOUNCE_MS,
      () => void attempt(0)
    )
    return () => schedule.abort()
  }, [
    blockingCamera,
    isDone,
    isDragging,
    isSnapshotCurrent,
    savePrevizSnapshot,
    snapshotKey,
  ])

  const buildLabel = isBuilding
    ? "Building…"
    : !layout
      ? highFidelity
        ? `Build previz · ${countLabel(subjects.length, "mesh")}`
        : "Build previz"
      : newMeshCount > 0
        ? `Build previz · ${countLabel(newMeshCount, "new mesh")}`
        : subjectsChanged
          ? "Update previz"
          : "Previz is up to date"

  const failedAssets = highFidelity
    ? assets.filter((asset) => asset.status === "error")
    : []
  const hasChanges = hasWorldChanges(previz)
  const hiddenCount = previz?.hiddenIds.length ?? 0

  const emptyHint = !sceneStill
    ? "Upload a scene still in Scene first."
    : missingSheets > 0
      ? `Waiting for ${countLabel(missingSheets, "character sheet")}.`
      : subjects.length === 0
        ? "Select a cast member first."
        : null

  return (
    <div className="nodrag nopan flex h-full w-full flex-col gap-2.5">
      <div
        className="studio-tile relative w-full shrink-0 overflow-hidden bg-secondary"
        style={{ height: PREVIZ_VIEWPORT_HEIGHT }}
      >
        {layout && previz ? (
          <PrevizEditor
            highFidelity={highFidelity}
            layout={layout}
            onDragChange={setIsDragging}
            previz={previz}
            viewportRef={viewportRef}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
            {isBuilding ? (
              <>
                <Spinner label="Blocking the scene" size="sm" />
                <p className="text-shimmer text-xs">Blocking the scene…</p>
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-foreground">
                  3D previz of the scene
                </p>
                <p className="max-w-xs text-xs text-muted-foreground">
                  {emptyHint ??
                    "An agent blocks the room and everyone in it from the scene still and brief. Cast and props are drawn as basic shapes. Turn on high-fidelity meshes to build them (only on fal; a few minutes and credits each). Other people appear as mannequins."}
                </p>
              </>
            )}
          </div>
        )}

        {isBuilding && layout && highFidelity && (
          <Badge
            className="pointer-events-none absolute top-2.5 right-2.5"
            variant="overlay"
          >
            <Spinner size="xs" />
            Building meshes…
          </Badge>
        )}
      </div>

      <div className="flex min-h-7 shrink-0 flex-wrap items-center gap-1.5">
        <StepAction
          disabled={!layout || isBuilding}
          icon={<RegenerateIcon aria-hidden="true" />}
          onClick={() => void reblockPreviz()}
          size="compact"
          title="Have the agent place everything again. Built meshes are kept."
          variant="raised"
        >
          Re-block
        </StepAction>
        <StepAction
          disabled={!layout}
          icon={<ResetIcon aria-hidden="true" />}
          onClick={() => {
            if (layout) viewportRef.current?.setView(layout.camera)
          }}
          size="compact"
          title="Return to the camera that matches the scene still"
          variant="raised"
        >
          Match still
        </StepAction>
        <StepAction
          disabled={!layout}
          icon={<CheckIcon aria-hidden="true" />}
          onClick={() => {
            const view = viewportRef.current?.getView()
            if (view) setPrevizBlockingCamera(view)
          }}
          size="compact"
          title="Use the current view for the blocking frame sent to Bursts"
          variant="raised"
        >
          Set blocking frame
        </StepAction>
        <label
          className="ml-auto flex items-center gap-2 text-xs text-muted-foreground"
          title={
            canBuildMeshes
              ? undefined
              : `3D meshes: ${unavailableReason(provider)}. Previz uses basic shapes.`
          }
        >
          <span>High-fidelity meshes</span>
          <Switch
            checked={highFidelity}
            disabled={isBuilding || !canBuildMeshes}
            onCheckedChange={setPrevizHighFidelity}
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Use in Bursts</span>
          <Switch
            checked={previz?.useInBursts ?? true}
            disabled={!previz}
            onCheckedChange={setPrevizUseInBursts}
          />
        </label>
      </div>

      <div className="flex min-h-7 shrink-0 flex-wrap items-center gap-1.5 text-xs">
        {layout && (
          <span className="text-muted-foreground">
            Click anything to select it, then drag the handles or type exact
            values. Press M for a larger view.
          </span>
        )}

        {layout && hiddenCount > 0 && (
          <StepAction
            className="ml-auto"
            icon={<CheckIcon aria-hidden="true" />}
            onClick={showAllPrevizObjects}
            size="compact"
            variant="raised"
          >
            {hiddenCount} hidden · Show all
          </StepAction>
        )}

        {layout && hasChanges && (
          <StepAction
            className={cn(hiddenCount === 0 && "ml-auto")}
            icon={<ResetIcon aria-hidden="true" />}
            onClick={resetPrevizWorld}
            size="compact"
            variant="raised"
          >
            Reset all changes
          </StepAction>
        )}
      </div>

      {(previz?.error || failedAssets.length > 0) && (
        <div
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto text-xs text-destructive"
          role="alert"
        >
          {previz?.error && <p className="line-clamp-2">{previz.error}</p>}
          {failedAssets.map((asset) => (
            <p className="flex items-center gap-2" key={asset.id}>
              <span className="truncate">
                {asset.label}: {asset.error ?? "Mesh failed."}
              </span>
              <StepAction
                disabled={isBuilding}
                icon={<RegenerateIcon aria-hidden="true" />}
                onClick={() => void retryPrevizAsset(asset.id)}
                size="compact"
                variant="raised"
              >
                Retry
              </StepAction>
            </p>
          ))}
        </div>
      )}

      <StepAction
        className="mt-auto"
        disabled={!canBuild}
        icon={<ProceedIcon aria-hidden="true" />}
        isLoading={isBuilding}
        loadingLabel="Building…"
        onClick={() => void buildPreviz()}
      >
        {buildLabel}
      </StepAction>
    </div>
  )
})
