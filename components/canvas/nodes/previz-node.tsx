"use client"

import { useAtomValue } from "jotai"
import dynamic from "next/dynamic"
import {
  memo,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import type { PrevizViewportHandle } from "@/components/canvas/previz/previz-types"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  previzAtom,
  previzHighFidelityAtom,
  previzSubjectsAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import { PREVIZ_VIEWPORT_HEIGHT } from "@/lib/canvas/layout"
import {
  CheckIcon,
  ProceedIcon,
  RegenerateIcon,
  ResetIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "@/lib/icons"
import { applyEditPatch, findPlacement, planPrevizAssets } from "@/lib/previz/layout"
import { cn } from "@/lib/utils"

const PrevizViewport = dynamic(
  () => import("@/components/canvas/previz/previz-viewport"),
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

const ROTATE_STEP_DEGREES = 15
const SCALE_STEP = 1.1

/** Plural-aware "3 meshes". */
function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`
}

/**
 * Step 06 · Previz. A generated 3D world of the scene: the layout agent blocks
 * it from the scene still, a mesh is built for every character and prop, and
 * the user orbits it and drags figures where they should stand. The blocking
 * frame rendered from it goes to Bursts as an extra reference.
 */
export const PrevizNode = memo(function PrevizNode() {
  const {
    buildPreviz,
    editPrevizItem,
    reblockPreviz,
    resetPrevizEdits,
    retryPrevizAsset,
    savePrevizSnapshot,
    setPrevizBlockingCamera,
    setPrevizHighFidelity,
    setPrevizUseInBursts,
  } = useCanvasActions()

  const previz = useAtomValue(previzAtom)
  const highFidelity = useAtomValue(previzHighFidelityAtom)
  const sceneStill = useAtomValue(sceneStillImageAtom)
  const { missingSheets, subjects } = useAtomValue(previzSubjectsAtom)

  const viewportRef = useRef<PrevizViewportHandle>(null)
  const lastSnapshotKeyRef = useRef<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isZoomActive, setIsZoomActive] = useState(false)

  const isBuilding = previz?.status === "generating"
  const layout = previz?.layout ?? null
  const assets = previz?.assets ?? []
  const edits = previz?.edits ?? {}

  const plan = useMemo(
    () => planPrevizAssets(previz?.assets ?? [], subjects, 0, highFidelity),
    [highFidelity, previz?.assets, subjects]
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

  const selectedLabel =
    assets.find((asset) => asset.id === selectedId)?.label ??
    layout?.extras?.find((extra) => extra.id === selectedId)?.label ??
    null
  const selectedPlacement =
    layout && selectedId ? findPlacement(layout, selectedId) : null
  const selectedEdit = selectedId ? edits[selectedId] : undefined

  const blockingCamera = previz?.blockingCamera ?? layout?.camera ?? null
  const snapshotKey = useMemo(
    () =>
      JSON.stringify([
        layout,
        edits,
        blockingCamera,
        highFidelity,
        assets.map((asset) => asset.modelUrl ?? ""),
      ]),
    [assets, blockingCamera, edits, highFidelity, layout]
  )
  const hasSnapshot = Boolean(previz?.snapshotUrl)
  const isDone = previz?.status === "done"

  // Renders the blocking frame once the world has settled, then uploads it.
  useEffect(() => {
    if (!isDone || isDragging || !blockingCamera) return
    if (lastSnapshotKeyRef.current === snapshotKey && hasSnapshot) return

    let timer: ReturnType<typeof setTimeout>
    function attempt(retries: number) {
      const viewport = viewportRef.current
      if (!viewport || !blockingCamera) return
      if (viewport.isLoading() && retries < SNAPSHOT_MAX_RETRIES) {
        timer = setTimeout(() => attempt(retries + 1), SNAPSHOT_RETRY_MS)
        return
      }
      const image = viewport.snapshot(blockingCamera)
      if (!image) return
      lastSnapshotKeyRef.current = snapshotKey
      void savePrevizSnapshot(image)
    }
    timer = setTimeout(() => attempt(0), SNAPSHOT_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [
    blockingCamera,
    hasSnapshot,
    isDone,
    isDragging,
    savePrevizSnapshot,
    snapshotKey,
  ])

  function releaseZoom() {
    setIsZoomActive(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") releaseZoom()
  }

  function patchSelected(patch: { yaw?: number; scale?: number }) {
    if (!selectedPlacement || !selectedId) return
    editPrevizItem(
      selectedId,
      applyEditPatch(selectedPlacement, selectedEdit, patch)
    )
  }

  function handleMoveItem(assetId: string, x: number, z: number) {
    const placement = layout ? findPlacement(layout, assetId) : null
    if (!placement) return
    editPrevizItem(assetId, applyEditPatch(placement, edits[assetId], { x, z }))
  }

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
  const hasEdits = Object.keys(edits).length > 0

  let emptyHint: string | null = null
  if (!sceneStill) emptyHint = "Upload a scene still in 04 first."
  else if (subjects.length === 0 && missingSheets === 0)
    emptyHint = "Select a cast member first."
  else if (missingSheets > 0)
    emptyHint = `Waiting for ${countLabel(missingSheets, "character sheet")}.`

  return (
    <div className="nodrag nopan flex h-full w-full flex-col gap-2">
      <div
        className={cn(
          "studio-tile relative w-full shrink-0 overflow-hidden bg-secondary outline-none",
          isZoomActive && "nowheel"
        )}
        onKeyDown={handleKeyDown}
        onPointerDown={() => setIsZoomActive(true)}
        onPointerLeave={releaseZoom}
        style={{ height: PREVIZ_VIEWPORT_HEIGHT }}
        tabIndex={-1}
      >
        {layout ? (
          <PrevizViewport
            assets={assets}
            edits={edits}
            handleRef={viewportRef}
            highFidelity={highFidelity}
            layout={layout}
            onDragChange={setIsDragging}
            onMoveItem={handleMoveItem}
            onSelect={setSelectedId}
            selectedId={selectedId}
            zoomEnabled={isZoomActive}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
            {isBuilding ? (
              <>
                <Spinner label="Blocking the scene" size="sm" />
                <p className="text-xs text-shimmer">Blocking the scene…</p>
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-foreground">
                  3D previz of the scene
                </p>
                <p className="max-w-xs text-xs text-muted-foreground">
                  {emptyHint ??
                    "An agent blocks the room and everyone in it from the scene still and brief. Cast and props are drawn as basic shapes. Turn on high-fidelity meshes to build them with fal (a few minutes and credits each). Other people appear as mannequins."}
                </p>
              </>
            )}
          </div>
        )}

        {layout && (
          <p
            aria-live="polite"
            className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white/80"
          >
            {isZoomActive
              ? "Scroll to zoom · Esc to release"
              : "Drag to orbit · click to zoom"}
          </p>
        )}
        {isBuilding && layout && highFidelity && (
          <p className="pointer-events-none absolute top-2 right-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white/80">
            <Spinner size="xs" />
            Building meshes…
          </p>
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
        <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          <span>High-fidelity meshes</span>
          <Switch
            checked={highFidelity}
            disabled={isBuilding}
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
        {selectedId && selectedLabel && selectedPlacement ? (
          <>
            <span className="max-w-32 truncate font-medium text-foreground">
              {selectedLabel}
            </span>
            <StepAction
              onClick={() => patchSelected({ yaw: (selectedEdit?.yaw ?? selectedPlacement.yaw) - ROTATE_STEP_DEGREES })}
              icon={<ResetIcon aria-hidden="true" />}
              size="compact"
              variant="raised"
            >
              Rotate −{ROTATE_STEP_DEGREES}°
            </StepAction>
            <StepAction
              onClick={() => patchSelected({ yaw: (selectedEdit?.yaw ?? selectedPlacement.yaw) + ROTATE_STEP_DEGREES })}
              icon={<ResetIcon aria-hidden="true" />}
              size="compact"
              variant="raised"
            >
              Rotate +{ROTATE_STEP_DEGREES}°
            </StepAction>
            <StepAction
              onClick={() => patchSelected({ scale: (selectedEdit?.scale ?? 1) / SCALE_STEP })}
              icon={<ZoomOutIcon aria-hidden="true" />}
              size="compact"
              variant="raised"
            >
              Smaller
            </StepAction>
            <StepAction
              onClick={() => patchSelected({ scale: (selectedEdit?.scale ?? 1) * SCALE_STEP })}
              icon={<ZoomInIcon aria-hidden="true" />}
              size="compact"
              variant="raised"
            >
              Larger
            </StepAction>
            <StepAction
              disabled={!selectedEdit}
              onClick={() => editPrevizItem(selectedId, null)}
              icon={<RegenerateIcon aria-hidden="true" />}
              size="compact"
              variant="raised"
            >
              Reset
            </StepAction>
          </>
        ) : layout ? (
          <span className="text-muted-foreground">
            Click a person or prop to select it, then drag it across the floor.
          </span>
        ) : null}

        {layout && hasEdits && (
          <StepAction
            className="ml-auto"
            icon={<ResetIcon aria-hidden="true" />}
            onClick={resetPrevizEdits}
            size="compact"
            variant="raised"
          >
            Reset all moves
          </StepAction>
        )}
      </div>

      {(previz?.error || failedAssets.length > 0) && (
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto text-xs text-destructive" role="alert">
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
