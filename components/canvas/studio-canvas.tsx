"use client"

import {
  Background,
  BackgroundVariant,
  type ColorMode,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react"
import { useAtomValue, useSetAtom } from "jotai"
import { useTheme } from "next-themes"
import { memo, useEffect, useMemo, useRef } from "react"

import {
  burstSelectCountsAtom,
  type CanvasStepId,
  canvasFocusRequestAtom,
  directCastModeAtom,
  propSheetIdsAtom,
  requestCanvasFocusAtom,
  selectedVariantNumbersAtom,
} from "@/lib/atoms"
import { buildCanvasGraph } from "@/lib/canvas/build-graph"
import { getStepGroupRect, STEP_GROUP_SPECS } from "@/lib/canvas/layout"
import { CANVAS_EDGE_TYPES, CANVAS_NODE_TYPES } from "@/lib/canvas/node-types"

import { CanvasZoomControls } from "./canvas-zoom-controls"

const USER_PAN_GUARD_MS = 4_000
const PRO_OPTIONS = { hideAttribution: true } as const

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  )
}

function StudioCanvasInner() {
  const { resolvedTheme } = useTheme()
  const { fitBounds, fitView } = useReactFlow()

  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const isDirectCast = useAtomValue(directCastModeAtom)
  const propSheetIds = useAtomValue(propSheetIdsAtom)
  const burstSelectCounts = useAtomValue(burstSelectCountsAtom)
  const focusRequest = useAtomValue(canvasFocusRequestAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const selectedCountRef = useRef(selectedVariantNumbers.length)
  const propCountRef = useRef(propSheetIds.length)
  const lastUserMoveAtRef = useRef(0)

  useEffect(() => {
    selectedCountRef.current = selectedVariantNumbers.length
  }, [selectedVariantNumbers.length])

  useEffect(() => {
    propCountRef.current = propSheetIds.length
  }, [propSheetIds.length])

  // Build deterministic nodes & edges only when structural selection changes.
  const { edges, nodes } = useMemo(
    () =>
      buildCanvasGraph({
        burstSelectCounts,
        isDirectCast,
        propSheetIds,
        selectedVariantNumbers,
      }),
    [burstSelectCounts, isDirectCast, propSheetIds, selectedVariantNumbers]
  )

  // Glide camera when a step focus request arrives.
  useEffect(() => {
    if (!focusRequest) return

    const recentlyMovedByUser =
      Date.now() - lastUserMoveAtRef.current < USER_PAN_GUARD_MS
    if (focusRequest.reason === "auto" && recentlyMovedByUser) {
      return
    }

    const rect = getStepGroupRect(
      focusRequest.stepId,
      selectedCountRef.current,
      propCountRef.current
    )

    const rafId = window.requestAnimationFrame(() => {
      void fitBounds(rect, {
        duration: 550,
        padding: 0.14,
      })
    })

    return () => window.cancelAnimationFrame(rafId)
  }, [fitBounds, focusRequest])

  // Keyboard shortcuts: 1-7 focus steps 01-07, F fits entire pipeline.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return

      if (event.key.toLowerCase() === "f") {
        event.preventDefault()
        void fitView({ duration: 450, padding: 0.08 })
        return
      }

      const stepNumber = Number(event.key)
      if (stepNumber >= 1 && stepNumber <= STEP_GROUP_SPECS.length) {
        const spec = STEP_GROUP_SPECS[stepNumber - 1]
        if (spec) {
          event.preventDefault()
          requestCanvasFocus({
            reason: "user",
            stepId: spec.stepId as CanvasStepId,
          })
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [fitView, requestCanvasFocus])

  const colorMode: ColorMode = resolvedTheme === "dark" ? "dark" : "light"

  return (
    <div className="relative h-full w-full flex-1 overflow-hidden">
      <ReactFlow
        colorMode={colorMode}
        edges={edges}
        edgeTypes={CANVAS_EDGE_TYPES}
        elementsSelectable={false}
        maxZoom={1.75}
        minZoom={0.2}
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
        <Background
          color="color-mix(in oklab, var(--foreground) 8%, transparent)"
          gap={160}
          lineWidth={1}
          variant={BackgroundVariant.Lines}
        />
        <CanvasZoomControls />
      </ReactFlow>
    </div>
  )
}

/**
 * Full-bleed React Flow pipeline canvas hosting all 7 step groups (`01 · Reference`
 * through `07 · Selects`) with trackpad-native pan/zoom and smooth step focus.
 */
export const StudioCanvas = memo(function StudioCanvas() {
  return (
    <ReactFlowProvider>
      <StudioCanvasInner />
    </ReactFlowProvider>
  )
})
