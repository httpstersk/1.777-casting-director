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
  sceneBriefAtom,
  sceneStillImageAtom,
  worldAtom,
  worldEditStillAtom,
  worldRefinedAtom,
} from "@/lib/atoms"
import { WORLD_VIEWPORT_HEIGHT } from "@/lib/canvas/layout"
import { ProceedIcon, RegenerateIcon, ResetIcon } from "@/lib/icons"
import {
  WORLD_DRAFT_COST_USD,
  WORLD_REFINED_COST_USD,
} from "@/lib/pipeline/constants"
import { isWorldRunning, isWorldStale } from "@/lib/world/state"
import { cn } from "@/lib/utils"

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
 * Step 06B · World. World Labs Atlas invents extra views around the scene
 * still, the user drops bad ones, and a Gaussian splat is built from the rest.
 * The splat is explored in the node. It is a viewer only and feeds nothing else.
 */
export const WorldNode = memo(function WorldNode() {
  const {
    buildWorld,
    generateWorldViews,
    retryWorld,
    setWorldEditStill,
    setWorldRefined,
    setWorldViewExcluded,
  } = useCanvasActions()

  const world = useAtomValue(worldAtom)
  const refined = useAtomValue(worldRefinedAtom)
  const editStill = useAtomValue(worldEditStillAtom)
  const hasBrief = useAtomValue(sceneBriefAtom).trim().length > 0
  const sceneStill = useAtomValue(sceneStillImageAtom)
  const viewportRef = useRef<WorldViewportHandle>(null)
  const [isZoomActive, setIsZoomActive] = useState(false)

  const status = world?.status ?? "idle"
  const isRunning = isWorldRunning(world)
  const isStale = isWorldStale(world, sceneStill)
  const keptViews = world?.views.filter((view) => !view.isExcluded).length ?? 0
  const buildCost = refined ? WORLD_REFINED_COST_USD : WORLD_DRAFT_COST_USD
  const costLabel = `$${buildCost.toFixed(2)}`

  let action: React.ReactNode
  if (status === "error") {
    action = (
      <StepAction
        icon={<RegenerateIcon aria-hidden="true" />}
        onClick={retryWorld}
      >
        Retry
      </StepAction>
    )
  } else if (status === "review") {
    action = (
      <StepAction
        disabled={keptViews === 0}
        icon={<ProceedIcon aria-hidden="true" />}
        onClick={buildWorld}
      >
        {`Build world · ${costLabel}`}
      </StepAction>
    )
  } else if (status === "done") {
    action = (
      <StepAction
        icon={<RegenerateIcon aria-hidden="true" />}
        onClick={generateWorldViews}
        variant={isStale ? "default" : "raised"}
      >
        {isStale ? "Still changed · Rebuild" : "Rebuild world"}
      </StepAction>
    )
  } else {
    action = (
      <StepAction
        disabled={!sceneStill}
        icon={<ProceedIcon aria-hidden="true" />}
        isLoading={isRunning}
        loadingLabel={
          status === "building"
            ? "Building world…"
            : status === "editing"
              ? "Editing still…"
              : "Generating views…"
        }
        onClick={generateWorldViews}
      >
        Generate views
      </StepAction>
    )
  }

  let stage: React.ReactNode
  if (status === "done" && world?.splatUrl && world.sourceCamera) {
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
          sourceCamera={world.sourceCamera}
          splatUrl={world.splatUrl}
          zoomEnabled={isZoomActive}
        />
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
  } else if (status === "review" && world) {
    stage = (
      <div className="flex h-full flex-col gap-2 p-2">
        <p className="shrink-0 text-xs text-muted-foreground">
          Drop any view that looks wrong. {keptViews} of {world.views.length}{" "}
          will build the world.
        </p>
        <div className="grid min-h-0 flex-1 grid-cols-4 gap-1.5 overflow-y-auto">
          {world.editedStillUrl && (
            <div
              className="relative aspect-video overflow-hidden rounded-md bg-black ring-2 ring-primary"
              title="The still with the brief's objects added. Every view is made from it."
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local generated file */}
              <img
                alt="Scene still with the brief's objects added"
                className="h-full w-full object-cover"
                src={world.editedStillUrl}
              />
              <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
                Edited still
              </span>
            </div>
          )}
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
  } else if (status === "error") {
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
  } else if (isRunning) {
    const label =
      status === "editing"
        ? "Adding the brief's objects to the still"
        : status === "posing"
          ? "Locating the camera in the still"
          : status === "viewing"
            ? `Generating views (round ${world?.viewRound ?? 1} of 2)`
            : refined
              ? "Building the refined world (15–25 min)"
              : "Building the world"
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
            ? "Atlas invents views around the room. Objects named in the scene brief from 04 are painted into the still first. You review the views, then a 3D splat is built (about $0.50 as a draft). The result is a viewer only."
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
        {(status === "idle" ||
          status === "review" ||
          status === "done" ||
          status === "error") && (
          <label
            className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground"
            title={
              hasBrief
                ? "Paint the objects from the scene brief into the still before the world is built"
                : "Write a scene brief in 04 to add objects"
            }
          >
            <span>Add brief</span>
            <Switch
              checked={editStill && hasBrief}
              disabled={!hasBrief}
              onCheckedChange={setWorldEditStill}
            />
          </label>
        )}
        {(status === "idle" ||
          status === "review" ||
          status === "done" ||
          status === "error") && (
          <label
            className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground"
            title={`Refined: about $${WORLD_REFINED_COST_USD}, 15–25 minutes`}
          >
            <span>Refined</span>
            <Switch checked={refined} onCheckedChange={setWorldRefined} />
          </label>
        )}
        {status === "review" && (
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
        <div className="min-w-0 flex-1">{action}</div>
      </div>
    </div>
  )
})
