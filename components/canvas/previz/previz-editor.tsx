"use client"

import { Dialog } from "@base-ui/react/dialog"
import { useAtomValue, useSetAtom } from "jotai"
import {
  type ComponentProps,
  type KeyboardEvent,
  type RefObject,
  useMemo,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { activeThreadIdAtom } from "@/lib/atoms"
import type {
  PrevizLayout,
  PrevizState,
  PrevizTransform,
} from "@/lib/pipeline/types"
import {
  previzHistoryAtom,
  previzLiveTransformAtom,
} from "@/lib/previz/editor-atoms"
import { historyFor } from "@/lib/previz/history"
import {
  boundingRadius,
  listPrevizObjects,
  type PrevizObject,
  scaledSize,
} from "@/lib/previz/objects"
import {
  dropToFloor,
  sanitizeTransform,
  transformToCamera,
  vec3,
} from "@/lib/previz/transform"
import { cn } from "@/lib/utils"
import { isTypingTarget } from "@/lib/utils/dom"

import { PrevizInspector } from "./previz-inspector"
import { PrevizOutliner } from "./previz-outliner"
import { PrevizToolbar } from "./previz-toolbar"
import type {
  PrevizSpace,
  PrevizTool,
  PrevizViewportHandle,
} from "./previz-types"

import PrevizViewport from "./previz-viewport"

const NUDGE_METRES = 0.1
const NUDGE_METRES_LARGE = 1
const TURN_DEGREES = 15

interface PrevizEditorProps {
  highFidelity: boolean
  layout: PrevizLayout
  /** True while an object is being dragged, so no blocking frame is rendered mid-drag. */
  onDragChange: (isDragging: boolean) => void
  previz: PrevizState
  viewportRef: RefObject<PrevizViewportHandle | null>
}

/**
 * The previz viewport with everything for editing it: the transform toolbar,
 * the inspector, undo and redo, keyboard shortcuts, and a focus mode that
 * moves the same live viewport into a large dialog next to the object list.
 */
export function PrevizEditor({
  highFidelity,
  layout,
  onDragChange,
  previz,
  viewportRef,
}: PrevizEditorProps) {
  const actions = useCanvasActions()
  const setLive = useSetAtom(previzLiveTransformAtom)
  const history = historyFor(
    useAtomValue(previzHistoryAtom),
    useAtomValue(activeThreadIdAtom)
  )

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tool, setTool] = useState<PrevizTool>("move")
  const [space, setSpace] = useState<PrevizSpace>("world")
  const [isSnapOn, setIsSnapOn] = useState(false)
  const [isShiftHeld, setIsShiftHeld] = useState(false)
  const [isFocus, setIsFocus] = useState(false)
  const [isFocusMounted, setIsFocusMounted] = useState(false)
  const [isZoomActive, setIsZoomActive] = useState(false)

  const surfaceRef = useRef<HTMLDivElement>(null)
  /** The viewport's DOM lives here and is moved between the node and the focus dialog, so it never remounts. */
  const [host] = useState(() => {
    const element = document.createElement("div")
    element.className = "h-full w-full"
    return element
  })

  const objects = useMemo(() => listPrevizObjects(previz), [previz])
  const selected = objects.find((object) => object.id === selectedId) ?? null
  const activeTool: PrevizTool =
    tool === "scale" && selected?.scaleMode === "none" ? "move" : tool
  const snap = isSnapOn !== isShiftHeld
  const isZoomEnabled = isFocus || isZoomActive

  function attachHost(slot: HTMLDivElement | null) {
    if (slot && host.parentElement !== slot) slot.appendChild(host)
  }

  function setFocusOpen(next: boolean) {
    if (next) setIsFocusMounted(true)
    setIsFocus(next)
  }

  function toggleFocus() {
    setFocusOpen(!isFocus)
    requestAnimationFrame(() =>
      surfaceRef.current?.focus({ preventScroll: true })
    )
  }

  /** Stores where `object` stands now. The camera object is the blocking camera, so it goes there. */
  function commitTransform(object: PrevizObject, transform: PrevizTransform) {
    if (object.source.type === "camera") {
      actions.setPrevizBlockingCamera(
        transformToCamera(transform, object.source.camera)
      )
    } else {
      actions.transformPrevizObject(object.id, transform)
    }
  }

  function handleTransform(id: string, transform: PrevizTransform) {
    const object = objects.find((item) => item.id === id)
    if (object) commitTransform(object, transform)
  }

  function patchSelected(patch: Partial<PrevizTransform>) {
    if (!selected) return
    commitTransform(
      selected,
      sanitizeTransform(
        { ...selected.transform, ...patch },
        selected.scaleMode,
        selected.transform
      )
    )
  }

  function nudgeSelected(dx: number, dz: number) {
    if (!selected) return
    const { position } = selected.transform
    patchSelected({
      position: vec3(position.x + dx, position.y, position.z + dz),
    })
  }

  function turnSelected(degrees: number) {
    if (!selected) return
    const { rotation } = selected.transform
    patchSelected({
      rotation: vec3(rotation.x, rotation.y + degrees, rotation.z),
    })
  }

  function frameSelected() {
    const viewport = viewportRef.current
    if (!viewport) return
    if (!selected) {
      viewport.setView(layout.camera)
      return
    }
    const { position } = selected.transform
    const lift = selected.pivot === "base" ? scaledSize(selected).y / 2 : 0
    viewport.frame(
      vec3(position.x, position.y + lift, position.z),
      boundingRadius(selected)
    )
  }

  function duplicateSelected() {
    if (selected?.kind !== "set") return
    const copyId = actions.duplicatePrevizSetPiece(selected.id)
    if (copyId) setSelectedId(copyId)
  }

  function deleteSelected() {
    if (selected?.kind !== "set") return
    actions.removePrevizSetPiece(selected.id)
    setSelectedId(null)
  }

  function resetSelected() {
    if (!selected) return
    if (selected.kind === "camera") actions.setPrevizBlockingCamera(null)
    else actions.transformPrevizObject(selected.id, null)
  }

  function changeFov(fov: number) {
    if (selected?.source.type !== "camera") return
    actions.setPrevizBlockingCamera({ ...selected.source.camera, fov })
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Shift") setIsShiftHeld(true)
    if (isTypingTarget(event.target)) return

    const key = event.key.toLowerCase()
    const hasModifier = event.metaKey || event.ctrlKey
    if (hasModifier) {
      if (key === "z") {
        if (event.shiftKey) actions.redoPreviz()
        else actions.undoPreviz()
      } else if (key === "y") actions.redoPreviz()
      else if (key === "d") duplicateSelected()
      else return
    } else if (event.altKey) return
    else if (key === "w") setTool("move")
    else if (key === "e") setTool("rotate")
    else if (key === "r") {
      if (selected?.scaleMode !== "none") setTool("scale")
    } else if (key === "x")
      setSpace((current) => (current === "world" ? "local" : "world"))
    else if (key === "f") frameSelected()
    else if (key === "m") toggleFocus()
    else if (key === "h") {
      if (selected?.kind === "set") {
        actions.setPrevizObjectHidden(selected.id, !selected.isHidden)
      }
    } else if (key === "delete" || key === "backspace") deleteSelected()
    else if (key === "[") turnSelected(-TURN_DEGREES)
    else if (key === "]") turnSelected(TURN_DEGREES)
    else if (key === "escape") {
      if (selected) setSelectedId(null)
      else setIsZoomActive(false)
    } else if (key.startsWith("arrow")) {
      const step = event.shiftKey ? NUDGE_METRES_LARGE : NUDGE_METRES
      if (key === "arrowleft") nudgeSelected(-step, 0)
      else if (key === "arrowright") nudgeSelected(step, 0)
      else if (key === "arrowup") nudgeSelected(0, -step)
      else nudgeSelected(0, step)
    } else if (!/^[0-9]$/.test(key)) return

    // Digits would otherwise focus a canvas step while the viewport has focus.
    event.preventDefault()
    event.stopPropagation()
  }

  const hint = isZoomActive
    ? "Scroll to zoom · Esc to release"
    : selected
      ? "Drag to move · W E R switch tools · Esc to deselect"
      : "Click an object to select it · drag to orbit"

  const surface = (
    <div
      className={cn(
        "relative h-full w-full outline-none",
        isZoomEnabled && "nowheel"
      )}
      onBlur={() => setIsShiftHeld(false)}
      onKeyDown={handleKeyDown}
      onKeyUp={(event) => {
        if (event.key === "Shift") setIsShiftHeld(false)
      }}
      onPointerDown={(event) => {
        setIsZoomActive(true)
        event.currentTarget.focus({ preventScroll: true })
      }}
      onPointerLeave={() => setIsZoomActive(false)}
      ref={surfaceRef}
      tabIndex={-1}
    >
      <PrevizViewport
        floorDepth={layout.floorDepth}
        floorWidth={layout.floorWidth}
        handleRef={viewportRef}
        highFidelity={highFidelity}
        layoutCamera={layout.camera}
        objects={objects}
        onDragChange={onDragChange}
        onLiveTransform={(id, transform) =>
          setLive(transform ? { id, transform } : null)
        }
        onSelect={setSelectedId}
        onTransform={handleTransform}
        selectedId={selectedId}
        snap={snap}
        space={space}
        tool={activeTool}
        zoomEnabled={isZoomEnabled}
      />

      <PrevizToolbar
        canRedo={history.future.length > 0}
        canUndo={history.past.length > 0}
        isFocus={isFocus}
        isScaleDisabled={selected?.scaleMode === "none"}
        isSnapOn={snap}
        onFocusToggle={toggleFocus}
        onRedo={actions.redoPreviz}
        onSnapToggle={() => setIsSnapOn((current) => !current)}
        onSpaceToggle={() =>
          setSpace((current) => (current === "world" ? "local" : "world"))
        }
        onToolChange={setTool}
        onUndo={actions.undoPreviz}
        space={space}
        tool={activeTool}
      />

      {selected && (
        <PrevizInspector
          blockingFrameUrl={previz.snapshotUrl}
          fov={(previz.blockingCamera ?? layout.camera).fov}
          key={selected.id}
          object={selected}
          onDelete={deleteSelected}
          onDropToFloor={() =>
            patchSelected({
              position: dropToFloor(selected.transform).position,
            })
          }
          onDuplicate={duplicateSelected}
          onFovChange={changeFov}
          onHiddenChange={(hidden) =>
            actions.setPrevizObjectHidden(selected.id, hidden)
          }
          onLookThrough={() => {
            if (selected.source.type === "camera") {
              viewportRef.current?.setView(selected.source.camera)
            }
          }}
          onPatch={patchSelected}
          onReset={resetSelected}
        />
      )}

      <p
        aria-live="polite"
        className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 inline-flex h-6 items-center rounded-full bg-media/60 px-2.5 text-xs text-hud-foreground backdrop-blur-xs"
      >
        {hint}
      </p>
    </div>
  )

  return (
    <>
      <div
        className="absolute inset-0"
        ref={isFocusMounted ? undefined : attachHost}
      />
      {createPortal(surface, host)}

      <PrevizFocusDialog
        attachHost={attachHost}
        initialFocus={surfaceRef}
        isOpen={isFocus}
        objects={objects}
        onHiddenChange={actions.setPrevizObjectHidden}
        onOpenChange={(open, details) => {
          if (!open && details?.reason === "escape-key" && selectedId) {
            setSelectedId(null)
            return
          }
          setFocusOpen(open)
        }}
        onOpenChangeComplete={(open) => {
          if (!open) setIsFocusMounted(false)
        }}
        onSelect={setSelectedId}
        selectedId={selectedId}
      />
    </>
  )
}

type PrevizFocusDialogProps = ComponentProps<typeof PrevizOutliner> & {
  attachHost: (slot: HTMLDivElement | null) => void
  initialFocus: RefObject<HTMLDivElement | null>
  isOpen: boolean
  onOpenChange: (open: boolean, details?: { reason?: string }) => void
  onOpenChangeComplete: (open: boolean) => void
}

/** The focus view hosts the same live viewport next to the object list. */
function PrevizFocusDialog({
  attachHost,
  initialFocus,
  isOpen,
  objects,
  onHiddenChange,
  onOpenChange,
  onOpenChangeComplete,
  onSelect,
  selectedId,
}: PrevizFocusDialogProps) {
  return (
    <Dialog.Root
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      open={isOpen}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-scrim transition-opacity duration-150 motion-reduce:transition-none data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          className="fixed inset-4 z-50 flex gap-2 rounded-group bg-card p-2 transition-opacity duration-150 outline-none motion-reduce:transition-none data-ending-style:opacity-0 data-starting-style:opacity-0"
          initialFocus={initialFocus}
        >
          <Dialog.Title className="sr-only">Previz focus mode</Dialog.Title>
          <PrevizOutliner
            objects={objects}
            onHiddenChange={onHiddenChange}
            onSelect={onSelect}
            selectedId={selectedId}
          />
          <div
            className="studio-tile relative min-w-0 flex-1 overflow-hidden bg-secondary"
            ref={attachHost}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
