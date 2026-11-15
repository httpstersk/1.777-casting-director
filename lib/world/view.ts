import type { WorldState, WorldStatus } from "@/lib/pipeline/types"

import { hasMeshFailureWithSplat, isWorldRunning } from "./machine"
import { isWorldStale } from "./state"

/** What the World node's main area shows. */
export type WorldStage = "empty" | "error" | "progress" | "review" | "viewer"

/** What the World node's main button does. */
export type WorldActionKind = "build" | "generate" | "rebuild" | "retry"

/** Plain-language progress line while a stage runs. */
export function worldProgressLabel(
  status: WorldStatus,
  buildRefined: boolean
): string {
  switch (status) {
    case "captioning":
      return "Describing the scene still"
    case "posing":
      return "Locating the camera in the still"
    case "viewing":
      return "Painting views with Chisel"
    case "meshing":
      return "Turning the splat into a mesh"
    case "building":
      return buildRefined
        ? "Building the refined world (15–25 min)"
        : "Building the world"
    default:
      return ""
  }
}

/** Label of the main button while its stage runs. */
function loadingLabel(status: WorldStatus): string {
  switch (status) {
    case "building":
      return "Building world…"
    case "captioning":
      return "Captioning still…"
    case "meshing":
      return "Building mesh…"
    default:
      return "Generating views…"
  }
}

/** Everything the World node needs to draw itself, from the saved world and two inputs. */
export interface WorldView {
  action: {
    disabled: boolean
    isEmphasized: boolean
    isLoading: boolean
    kind: WorldActionKind
    label: string
    loadingLabel: string
  }
  /** A mesh failed and the finished splat is still shown. */
  canDismissMeshFailure: boolean
  /** The failed or finished run can be thrown away for a new one. */
  canStartOver: boolean
  isRunning: boolean
  isStale: boolean
  keptViews: number
  /** A mesh is being built over the viewer. */
  meshProgressLabel: string | null
  progressLabel: string
  showMeshAction: boolean
  showRegenerateViews: boolean
  showToggles: boolean
  stage: WorldStage
  status: WorldStatus
}

/** Derives the World node's view in one place. */
export function resolveWorldView(
  world: WorldState | null,
  inputs: { buildCostLabel: string; sceneStill: string | null }
): WorldView {
  const status: WorldStatus = world?.status ?? "idle"
  const isRunning = isWorldRunning(world)
  const isStale = isWorldStale(world, inputs.sceneStill)
  const keptViews = world?.views.filter((view) => !view.isExcluded).length ?? 0
  const hasSplat = Boolean(world?.splatUrl && world.sourceCamera)
  const meshFailureWithSplat = hasMeshFailureWithSplat(world)

  let stage: WorldStage = "empty"
  if (
    hasSplat &&
    (status === "done" || status === "meshing" || meshFailureWithSplat)
  ) {
    stage = "viewer"
  } else if (status === "review") stage = "review"
  else if (status === "error") stage = "error"
  else if (isRunning) stage = "progress"

  let action: WorldView["action"]
  const base = {
    disabled: false,
    isEmphasized: false,
    isLoading: false,
    loadingLabel: loadingLabel(status),
  }
  if (status === "error") {
    action = { ...base, kind: "retry", label: "Retry" }
  } else if (status === "review") {
    action = {
      ...base,
      disabled: keptViews === 0,
      kind: "build",
      label: `Build world · ${inputs.buildCostLabel}`,
    }
  } else if (status === "done") {
    action = {
      ...base,
      isEmphasized: isStale,
      kind: "rebuild",
      label: isStale ? "Still changed · Rebuild" : "Rebuild world",
    }
  } else {
    action = {
      ...base,
      disabled: !inputs.sceneStill,
      isLoading: isRunning,
      kind: "generate",
      label: "Generate views",
    }
  }

  return {
    action,
    canDismissMeshFailure: meshFailureWithSplat,
    canStartOver: status === "error" && Boolean(inputs.sceneStill),
    isRunning,
    isStale,
    keptViews,
    meshProgressLabel:
      status === "meshing" && stage === "viewer"
        ? worldProgressLabel("meshing", false)
        : null,
    progressLabel: worldProgressLabel(status, world?.buildRefined ?? false),
    showMeshAction: status === "done",
    showRegenerateViews: status === "review",
    showToggles: !isRunning,
    stage,
    status,
  }
}
