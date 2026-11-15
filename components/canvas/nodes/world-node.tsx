"use client"

import { useAtomValue } from "jotai"
import dynamic from "next/dynamic"
import { memo, useEffect, useRef, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { StepAction } from "@/components/canvas/step-action/step-action"
import type { WorldViewportHandle } from "@/components/canvas/world/world-viewport"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  sceneStillImageAtom,
  worldAtom,
  worldMatchStillAtom,
  worldRefinedAtom,
} from "@/lib/atoms"
import { WORLD_VIEWPORT_HEIGHT } from "@/lib/canvas/layout"
import { ProceedIcon, RegenerateIcon, ResetIcon } from "@/lib/icons"
import {
  WORLD_DRAFT_COST_USD,
  WORLD_REFINED_COST_USD,
} from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"
import { resolveWorldView } from "@/lib/world/view"

const WorldViewport = dynamic(
  () => import("@/components/canvas/world/world-viewport"),
  {
    loading: () => (
      <div className="flex h-full w-full items-center justify-center">
        <Spinner label="Loading 3D viewport" size="sm" />
      </div>
    ),
    ssr: false,
  }
)

function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

/** Counts up from `startedAt` once a second. */
function Elapsed({ startedAt }: { startedAt?: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  if (!startedAt) return null
  return <span className="tabular-nums">{formatElapsed(now - startedAt)}</span>
}

function Stage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
      {children}
    </div>
  )
}

/**
 * Step 06B · World. The scene still's depth is the layout and World Labs Atlas
 * Chisel paints it, from a caption of the still, into views around the room.
 * The user drops bad views, and a Gaussian splat (and optionally a mesh) is
 * built from the rest. It is explored in the node. It is a viewer only and
 * feeds nothing else.
 */
export const WorldNode = memo(function WorldNode() {
  const {
    buildWorld,
    buildWorldMesh,
    dismissWorldMeshFailure,
    generateWorldViews,
    retryWorld,
    setWorldMatchStill,
    setWorldRefined,
    setWorldViewExcluded,
  } = useCanvasActions()

  const world = useAtomValue(worldAtom)
  const refined = useAtomValue(worldRefinedAtom)
  const matchStill = useAtomValue(worldMatchStillAtom)
  const sceneStill = useAtomValue(sceneStillImageAtom)
  const viewportRef = useRef<WorldViewportHandle>(null)
  const [isZoomActive, setIsZoomActive] = useState(false)
  const [viewMode, setViewMode] = useState<"mesh" | "splat">("splat")

  const view = resolveWorldView(world, {
    buildCostLabel: `$${(refined ? WORLD_REFINED_COST_USD : WORLD_DRAFT_COST_USD).toFixed(2)}`,
    sceneStill,
  })
  const { action: actionView, keptViews } = view

  const actionHandlers = {
    build: buildWorld,
    generate: generateWorldViews,
    rebuild: generateWorldViews,
    retry: retryWorld,
  } as const
  const actionIcons = {
    build: <ProceedIcon aria-hidden="true" />,
    generate: <ProceedIcon aria-hidden="true" />,
    rebuild: <RegenerateIcon aria-hidden="true" />,
    retry: <RegenerateIcon aria-hidden="true" />,
  } as const
  const action = (
    <StepAction
      disabled={actionView.disabled}
      icon={actionIcons[actionView.kind]}
      isLoading={actionView.isLoading}
      loadingLabel={actionView.loadingLabel}
      onClick={actionHandlers[actionView.kind]}
      variant={
        actionView.kind === "rebuild" && !actionView.isEmphasized
          ? "raised"
          : "default"
      }
    >
      {actionView.label}
    </StepAction>
  )

  let stage: React.ReactNode
  if (view.stage === "viewer" && world?.splatUrl && world.sourceCamera) {
    stage = (
      <div
        className={cn("h-full w-full outline-none", isZoomActive && "nowheel")}
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsZoomActive(false)
        }}
        onPointerDown={(event) => {
          setIsZoomActive(true)
          event.currentTarget.focus({ preventScroll: true })
        }}
        onPointerLeave={() => setIsZoomActive(false)}
        tabIndex={-1}
      >
        <WorldViewport
          handleRef={viewportRef}
          meshUrl={world.meshUrl}
          sourceCamera={world.sourceCamera}
          splatUrl={world.splatUrl}
          view={world.meshUrl ? viewMode : "splat"}
          zoomEnabled={isZoomActive}
        />
        {world.meshUrl && (
          <div className="absolute top-2 left-2 flex overflow-hidden rounded-full bg-black/55 text-xs text-white/85">
            {(["splat", "mesh"] as const).map((mode) => (
              <button
                aria-pressed={viewMode === mode}
                className={cn(
                  "px-2.5 py-1 capitalize hover:bg-black/70",
                  viewMode === mode && "bg-white/20"
                )}
                key={mode}
                onClick={() => setViewMode(mode)}
                type="button"
              >
                {mode}
              </button>
            ))}
          </div>
        )}
        {view.meshProgressLabel && (
          <p className="pointer-events-none absolute right-2 bottom-2 left-2 flex items-center justify-center gap-1.5 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white/80">
            <Spinner size="xs" />
            {view.meshProgressLabel}…
          </p>
        )}
        {view.canDismissMeshFailure && (
          <div
            className="absolute right-2 bottom-2 left-2 flex items-center gap-2 rounded-md bg-black/70 px-2 py-1 text-xs text-white"
            role="alert"
          >
            <span className="line-clamp-2 min-w-0 flex-1">
              Mesh failed: {world.error ?? "Something went wrong."}
            </span>
            <button
              className="shrink-0 underline"
              onClick={dismissWorldMeshFailure}
              type="button"
            >
              Dismiss
            </button>
          </div>
        )}
        <button
          className="absolute top-2 right-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs text-white/85 hover:bg-black/70"
          onClick={() => viewportRef.current?.reset()}
          type="button"
        >
          <ResetIcon aria-hidden="true" className="size-3" />
          Match still
        </button>
        <p className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white/80">
          {isZoomActive
            ? "Scroll to zoom · Esc to release"
            : "Drag to orbit · click, then scroll to zoom"}
        </p>
      </div>
    )
  } else if (view.stage === "review" && world) {
    stage = (
      <div className="flex h-full flex-col gap-2 p-2">
        <p className="shrink-0 text-xs text-muted-foreground">
          Drop any view that looks wrong. {keptViews} of {world.views.length}{" "}
          will build the world.
        </p>
        <div className="grid min-h-0 flex-1 grid-cols-4 gap-1.5 overflow-y-auto">
          {world.views.map((view) => (
            <button
              aria-pressed={view.isExcluded}
              className="relative aspect-video overflow-hidden rounded-md bg-black"
              key={view.id}
              onClick={() => setWorldViewExcluded(view.id, !view.isExcluded)}
              title={view.isExcluded ? "Bring back" : "Drop this view"}
              type="button"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local generated file */}
              <img
                alt={`Generated view ${view.id}`}
                className={cn(
                  "h-full w-full object-cover transition-opacity",
                  view.isExcluded && "opacity-25"
                )}
                src={view.url}
              />
              {view.isExcluded && (
                <span className="absolute inset-0 flex items-center justify-center text-xs text-white">
                  Dropped
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    )
  } else if (view.stage === "error") {
    stage = (
      <Stage>
        <p className="text-xs font-medium text-destructive">World failed</p>
        <p
          className="line-clamp-4 max-w-sm text-xs text-destructive"
          role="alert"
        >
          {world?.error ?? "Something went wrong."}
        </p>
        {world?.errorKind === "request" && (
          <p className="max-w-sm text-xs text-muted-foreground">
            The Atlas task may still be running. Retry checks it first and does
            not submit it again.
          </p>
        )}
      </Stage>
    )
  } else if (view.stage === "progress") {
    const label = view.progressLabel
    stage = (
      <Stage>
        <Spinner label={label} size="sm" />
        <p className="text-shimmer text-xs">{label}…</p>
        <p className="text-xs text-muted-foreground">
          <Elapsed startedAt={world?.startedAt} />
        </p>
      </Stage>
    )
  } else {
    stage = (
      <Stage>
        <p className="text-xs font-medium text-foreground">
          3D world from the scene still
        </p>
        <p className="max-w-xs text-xs text-muted-foreground">
          {sceneStill
            ? "The still's shapes become a 3D layout. Atlas Chisel paints it, as described by a caption of the still and the scene brief from 04, into views around the room. You review the views, then a 3D splat is built (about $0.50 as a draft). You can also turn it into a mesh. The result is a viewer only."
            : "Upload a scene still in 04 first."}
        </p>
      </Stage>
    )
  }

  return (
    <div className="nodrag nopan flex h-full w-full flex-col gap-2">
      <div
        className="studio-tile relative w-full shrink-0 overflow-hidden bg-secondary"
        style={{ height: WORLD_VIEWPORT_HEIGHT }}
      >
        {stage}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {view.showToggles && (
          <label
            className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground"
            title="Send the scene still to Chisel as a style reference, so the world keeps its palette and light"
          >
            <span>Match still</span>
            <Switch
              checked={matchStill}
              onCheckedChange={setWorldMatchStill}
            />
          </label>
        )}
        {view.showToggles && (
          <label
            className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground"
            title={`Refined: about $${WORLD_REFINED_COST_USD}, 15–25 minutes`}
          >
            <span>Refined</span>
            <Switch checked={refined} onCheckedChange={setWorldRefined} />
          </label>
        )}
        {view.showMeshAction && (
          <>
            <StepAction
              className="shrink-0"
              icon={<RegenerateIcon aria-hidden="true" />}
              onClick={buildWorldMesh}
              size="compact"
              title="Convert the splat into a textured GLB mesh"
              variant="raised"
            >
              {world?.meshUrl ? "Rebuild mesh" : "Build mesh"}
            </StepAction>
            {world?.meshUrl && (
              <a
                className="shrink-0 text-xs text-muted-foreground underline"
                download
                href={world.meshUrl}
              >
                GLB
              </a>
            )}
          </>
        )}
        {view.showRegenerateViews && (
          <StepAction
            className="shrink-0"
            icon={<RegenerateIcon aria-hidden="true" />}
            onClick={generateWorldViews}
            size="compact"
            title="Throw these views away and generate new ones"
            variant="raised"
          >
            Regenerate views
          </StepAction>
        )}
        {view.canStartOver && (
          <StepAction
            className="shrink-0"
            icon={<RegenerateIcon aria-hidden="true" />}
            onClick={generateWorldViews}
            size="compact"
            title="Throw this run away and start again from the scene still"
            variant="raised"
          >
            Start over
          </StepAction>
        )}
        <div className="min-w-0 flex-1">{action}</div>
      </div>
    </div>
  )
})
