"use client"

import {
  ReactFlow,
  ReactFlowProvider,
  type ReactFlowState,
  useOptionsStore,
  useReactFlow,
  useReactFlowStoreApi,
} from "@xyflow/react"
import { useAtomValue, useSetAtom, useStore as useJotaiStore } from "jotai"
import {
  memo,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react"

import { useMountEffect } from "@/hooks/use-mount-effect"
import { useWindowKeydown } from "@/hooks/use-window-keydown"
import {
  type CanvasStepId,
  canvasFocusRequestAtom,
  castVariantNumbersAtom,
  directCastModeAtom,
  directorTakeSlotsAtom,
  extraCharacterSlotsAtom,
  propSheetIdsAtom,
  requestCanvasFocusAtom,
  selectedVariantNumbersAtom,
  selectRowBurstIdsAtom,
  shotListRowCountAtom,
  uploadedCharacterSheetSlotsAtom,
} from "@/lib/atoms"
import { buildCanvasGraph } from "@/lib/canvas/build-graph"
import {
  getDirectorTakeRowRect,
  getStepGroupRect,
  STEP_GROUP_SPECS,
} from "@/lib/canvas/layout"
import { CANVAS_EDGE_TYPES, CANVAS_NODE_TYPES } from "@/lib/canvas/node-types"
import { isGlobalShortcutEvent } from "@/lib/utils"

import {
  CanvasBackground,
  nextCanvasBackgroundVariantId,
} from "./canvas-background"
import { CanvasZoomControls } from "./canvas-zoom-controls"
import {
  getCanvasMotionDuration,
  useCanvasFitPadding,
} from "./use-canvas-viewport"

const USER_PAN_GUARD_MS = 4_000
const DETAIL_ZOOM_THRESHOLD = 0.42
const PRO_OPTIONS = { hideAttribution: true } as const
const selectIsPanZoomReady = (state: ReactFlowState) => Boolean(state.panZoom)

interface CanvasViewportControllerProps {
  containerRef: RefObject<HTMLDivElement | null>
  lastUserMoveAtRef: RefObject<number>
}

/**
 * Isolated viewport & background controller mounted inside `<ReactFlow>`.
 * Keeps focus transitions, keyboard shortcuts, and background pattern cycling
 * out of `StudioCanvasInner` so none of them re-render `<ReactFlow>` or
 * rebuild the node/edge graph.
 */
const CanvasViewportController = memo(function CanvasViewportController({
  containerRef,
  lastUserMoveAtRef,
}: CanvasViewportControllerProps) {
  const { fitBounds, fitView, zoomIn, zoomOut } = useReactFlow()
  const { viewportStore } = useReactFlowStoreApi()
  const isPanZoomReady = useOptionsStore(selectIsPanZoomReady)
  const jotaiStore = useJotaiStore()
  const focusRequest = useAtomValue(canvasFocusRequestAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)
  const getFitPadding = useCanvasFitPadding()

  const [backgroundVariantId, setBackgroundVariantId] = useState(1)
  const hasCompletedInitialFocusRef = useRef(false)

  useMountEffect(() => {
    const syncDetail = (zoom: number) => {
      const container = containerRef.current
      if (!container) return
      const next = zoom >= DETAIL_ZOOM_THRESHOLD ? "full" : "compact"
      if (container.dataset.canvasDetail !== next) {
        container.dataset.canvasDetail = next
      }
    }
    syncDetail(viewportStore.getState().transform[2])
    return viewportStore.subscribe((state) => syncDetail(state.transform[2]))
  })

  // Read live structural counts and chrome insets on demand when a focus
  // request fires, without re-running the glide effect on sidebar or count changes.
  const runStepFocus = useEffectEvent(
    (stepId: CanvasStepId, directorTakeRow: number | undefined) => {
      const extraCharactersCount = jotaiStore.get(
        extraCharacterSlotsAtom
      ).length
      const uploadedSheetsCount = jotaiStore.get(
        uploadedCharacterSheetSlotsAtom
      ).length
      const propSheetsCount = jotaiStore.get(propSheetIdsAtom).length
      const directorTakesCount = jotaiStore.get(directorTakeSlotsAtom).length
      const selectBurstsCount = jotaiStore.get(selectRowBurstIdsAtom).length
      const castCount = jotaiStore.get(castVariantNumbersAtom).length
      const shotRowCount = jotaiStore.get(shotListRowCountAtom)

      const rect =
        stepId === "director" && directorTakeRow !== undefined
          ? getDirectorTakeRowRect(directorTakeRow)
          : getStepGroupRect(stepId, {
              extraCount: extraCharactersCount,
              propCount: propSheetsCount,
              selectRowCount: selectBurstsCount,
              selectedCount: castCount,
              shotRowCount,
              takeCount: directorTakesCount,
              uploadedSheetCount: uploadedSheetsCount,
            })

      const duration = hasCompletedInitialFocusRef.current
        ? getCanvasMotionDuration(550)
        : 0
      hasCompletedInitialFocusRef.current = true

      void fitBounds(rect, {
        duration,
        padding: getFitPadding("step"),
      })
    }
  )

  // Glide camera when a step focus request arrives and panZoom is initialized.
  useEffect(() => {
    if (!focusRequest || !isPanZoomReady) return

    const recentlyMovedByUser =
      Date.now() - lastUserMoveAtRef.current < USER_PAN_GUARD_MS
    if (focusRequest.reason === "auto" && recentlyMovedByUser) {
      return
    }

    const rafId = window.requestAnimationFrame(() => {
      runStepFocus(focusRequest.stepId, focusRequest.directorTakeRow)
    })

    return () => window.cancelAnimationFrame(rafId)
  }, [focusRequest, isPanZoomReady, lastUserMoveAtRef])

  // Keyboard shortcuts: Shift + P cycles the background field,
  // top-row 1–9, 0, and Shift+1 focus steps 01–11, F fits the entire pipeline,
  // and +/- zoom smoothly.
  useWindowKeydown((event) => {
    if (!isGlobalShortcutEvent(event)) return

    if (event.shiftKey && event.code === "KeyP") {
      event.preventDefault()
      setBackgroundVariantId(nextCanvasBackgroundVariantId)
      return
    }

    if (event.key.toLowerCase() === "f") {
      event.preventDefault()
      void fitView({
        duration: getCanvasMotionDuration(450),
        padding: getFitPadding("overview"),
      })
      return
    }

    if (event.key === "=" || event.key === "+") {
      event.preventDefault()
      void zoomIn({ duration: getCanvasMotionDuration(200) })
      return
    }

    if (event.key === "-" || event.key === "_") {
      event.preventDefault()
      void zoomOut({ duration: getCanvasMotionDuration(200) })
      return
    }

    if (event.shiftKey && event.code === "Digit1") {
      const spec = STEP_GROUP_SPECS.find(
        (candidate) => Number(candidate.code) === 11
      )
      if (spec) {
        event.preventDefault()
        requestCanvasFocus({
          reason: "user",
          stepId: spec.stepId,
        })
      }
      return
    }

    if (!event.shiftKey) {
      const stepNumber = event.key === "0" ? 10 : Number(event.key)
      if (stepNumber >= 1 && stepNumber <= 10) {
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
    }
  })

  return <CanvasBackground variantId={backgroundVariantId} />
})

function StudioCanvasInner() {
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const isDirectCast = useAtomValue(directCastModeAtom)
  const extraCharacters = useAtomValue(extraCharacterSlotsAtom)
  const uploadedCharacterSheets = useAtomValue(uploadedCharacterSheetSlotsAtom)
  const propSheetIds = useAtomValue(propSheetIdsAtom)
  const directorTakes = useAtomValue(directorTakeSlotsAtom)
  const selectBurstIds = useAtomValue(selectRowBurstIdsAtom)
  const shotRowCount = useAtomValue(shotListRowCountAtom)

  const containerRef = useRef<HTMLDivElement>(null)
  const lastUserMoveAtRef = useRef(0)

  const { edges, nodes } = buildCanvasGraph({
    directorTakes,
    extraCharacters,
    isDirectCast,
    propSheetIds,
    selectBurstIds,
    selectedVariantNumbers,
    shotRowCount,
    uploadedCharacterSheets,
  })

  return (
    <div
      className="relative h-full w-full flex-1 overflow-hidden"
      data-canvas-detail="full"
      ref={containerRef}
    >
      <ReactFlow
        edges={edges}
        edgesFocusable={false}
        edgesReconnectable={false}
        edgeTypes={CANVAS_EDGE_TYPES}
        elementsSelectable={false}
        elevateEdgesOnSelect={false}
        maxZoom={1.75}
        minZoom={0.15}
        nodes={nodes}
        nodesConnectable={false}
        nodesDraggable={false}
        nodesFocusable={false}
        nodeTypes={CANVAS_NODE_TYPES}
        onMoveStart={(event) => {
          if (event) {
            lastUserMoveAtRef.current = Date.now()
          }
        }}
        paneDragThreshold={4}
        panOnDrag
        panOnScroll
        proOptions={PRO_OPTIONS}
        zoomOnDoubleClick={false}
        zoomOnPinch
      >
        <CanvasViewportController
          containerRef={containerRef}
          lastUserMoveAtRef={lastUserMoveAtRef}
        />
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
