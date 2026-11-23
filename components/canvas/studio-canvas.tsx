"use client"

import {
  type ColorMode,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react"
import { useAtomValue, useSetAtom } from "jotai"
import { useTheme } from "next-themes"
import { memo, useEffect, useEffectEvent, useRef, useState } from "react"

import {
  type CanvasStepId,
  canvasFocusRequestAtom,
  directCastModeAtom,
  directorTakeSlotsAtom,
  extraCharacterSlotsAtom,
  propSheetIdsAtom,
  requestCanvasFocusAtom,
  selectedVariantNumbersAtom,
  selectRowBurstIdsAtom,
  uploadedCharacterSheetSlotsAtom,
} from "@/lib/atoms"
import { buildCanvasGraph } from "@/lib/canvas/build-graph"
import {
  getDirectorTakeRowRect,
  getStepGroupRect,
  STEP_GROUP_SPECS,
} from "@/lib/canvas/layout"
import { CANVAS_EDGE_TYPES, CANVAS_NODE_TYPES } from "@/lib/canvas/node-types"
import { useWindowKeydown } from "@/hooks/use-window-keydown"
import { isGlobalShortcutEvent } from "@/lib/utils"

import {
  CanvasBackground,
  nextCanvasBackgroundVariantId,
} from "./canvas-background"
import { CanvasZoomControls } from "./canvas-zoom-controls"

const USER_PAN_GUARD_MS = 4_000
const PRO_OPTIONS = { hideAttribution: true } as const

function StudioCanvasInner() {
  const { resolvedTheme } = useTheme()
  const { fitBounds, fitView } = useReactFlow()

  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const isDirectCast = useAtomValue(directCastModeAtom)
  const extraCharacters = useAtomValue(extraCharacterSlotsAtom)
  const uploadedCharacterSheets = useAtomValue(uploadedCharacterSheetSlotsAtom)
  const propSheetIds = useAtomValue(propSheetIdsAtom)
  const directorTakes = useAtomValue(directorTakeSlotsAtom)
  const selectBurstIds = useAtomValue(selectRowBurstIdsAtom)
  const focusRequest = useAtomValue(canvasFocusRequestAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const [backgroundVariantId, setBackgroundVariantId] = useState(1)

  const lastUserMoveAtRef = useRef(0)

  // An Effect Event reads the latest counts when a focus request arrives
  // without the glide effect re-running every time a count changes.
  const getFocusRect = useEffectEvent(
    (stepId: CanvasStepId, directorTakeRow: number | undefined) =>
      stepId === "director" && directorTakeRow !== undefined
        ? getDirectorTakeRowRect(directorTakeRow)
        : getStepGroupRect(
            stepId,
            selectedVariantNumbers.length +
              extraCharacters.length +
              uploadedCharacterSheets.length,
            propSheetIds.length,
            extraCharacters.length,
            directorTakes.length,
            selectBurstIds.length,
            uploadedCharacterSheets.length
          )
  )

  const { edges, nodes } = buildCanvasGraph({
    directorTakes,
    extraCharacters,
    isDirectCast,
    propSheetIds,
    selectBurstIds,
    selectedVariantNumbers,
    uploadedCharacterSheets,
  })

  // Glide camera when a step focus request arrives.
  useEffect(() => {
    if (!focusRequest) return

    const recentlyMovedByUser =
      Date.now() - lastUserMoveAtRef.current < USER_PAN_GUARD_MS
    if (focusRequest.reason === "auto" && recentlyMovedByUser) {
      return
    }

    const rect = getFocusRect(focusRequest.stepId, focusRequest.directorTakeRow)

    const rafId = window.requestAnimationFrame(() => {
      void fitBounds(rect, {
        duration: 550,
        padding: 0.14,
      })
    })

    return () => window.cancelAnimationFrame(rafId)
  }, [fitBounds, focusRequest])

  // Keyboard shortcuts: Shift + P cycles the background field,
  // top-row 1–9 and 0 focus steps 01–10, F fits the entire pipeline.
  useWindowKeydown((event) => {
    if (!isGlobalShortcutEvent(event)) return

    if (event.shiftKey && event.code === "KeyP") {
      event.preventDefault()
      setBackgroundVariantId(nextCanvasBackgroundVariantId)
      return
    }

    if (event.key.toLowerCase() === "f") {
      event.preventDefault()
      void fitView({ duration: 450, padding: 0.08 })
      return
    }

    const stepNumber = event.key === "0" ? 10 : Number(event.key)
    if (stepNumber >= 1 && stepNumber <= STEP_GROUP_SPECS.length) {
      const spec = STEP_GROUP_SPECS.find(
        (candidate) => Number(candidate.code) === stepNumber
      )
      if (spec) {
        event.preventDefault()
        requestCanvasFocus({
          reason: "user",
          stepId: spec.stepId,
        })
      }
    }
  })

  // "dark" is the app's default theme, so it is also the SSR default here;
  // treating only an explicit "light" as light avoids a hydration class
  // mismatch before next-themes has mounted.
  const colorMode: ColorMode = resolvedTheme === "light" ? "light" : "dark"

  return (
    <div className="relative h-full w-full flex-1 overflow-hidden">
      <ReactFlow
        colorMode={colorMode}
        edges={edges}
        edgeTypes={CANVAS_EDGE_TYPES}
        elementsSelectable={false}
        maxZoom={1.75}
        minZoom={0.15}
        nodes={nodes}
        nodesConnectable={false}
        nodesDraggable={false}
        nodeTypes={CANVAS_NODE_TYPES}
        onMoveStart={(event) => {
          if (event) {
            lastUserMoveAtRef.current = Date.now()
          }
        }}
        panOnDrag
        panOnScroll
        proOptions={PRO_OPTIONS}
        zoomOnDoubleClick={false}
        zoomOnPinch
      >
        <CanvasBackground variantId={backgroundVariantId} />
        <CanvasZoomControls />
      </ReactFlow>
    </div>
  )
}

/**
 * Full-bleed React Flow pipeline canvas hosting all 10 step groups (`01 · Reference`
 * through `10 · Director`) with trackpad-native pan/zoom and smooth step focus.
 */
export const StudioCanvas = memo(function StudioCanvas() {
  return (
    <ReactFlowProvider>
      <StudioCanvasInner />
    </ReactFlowProvider>
  )
})
