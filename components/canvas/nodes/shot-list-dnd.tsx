"use client"

import { type PointerEvent as ReactPointerEvent, type RefObject, useRef, useState } from "react"
import { createPortal } from "react-dom"

import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Badge } from "@/components/ui/badge"
import { useWindowKeydown } from "@/hooks/use-window-keydown"
import { resolveShotDropIndex } from "@/lib/pipeline/shot-slots"
import { cn } from "@/lib/utils"

/** Pointer travel distance (screen pixels) before a press activates a drag. */
const DRAG_THRESHOLD_PX = 5
/** Forgiving hit-test gutter expansion (screen pixels) around each storyboard card. */
const DROP_HIT_MARGIN_PX = 6

/** Active drag payload for reordering a storyboard shot panel. */
export interface ShotDragPayload {
  action: string
  durationSeconds: number
  frameUrl?: string
  fromIndex: number
  kind: "shot"
  shotId: string
  timecodeLabel: string
}

/** Active drag payload for dropping a pinned still onto a storyboard panel. */
export interface StillDragPayload {
  caption: string
  frameUrl: string
  kind: "still"
  stillIndex: number
  timestampSeconds: number
}

export type StoryboardDragPayload = ShotDragPayload | StillDragPayload

/** Resolved drop destination for a dragged shot panel. */
export interface ShotDropTarget {
  edge: "after" | "before"
  hoverShotId: string
  targetIndex: number
}

/** Resolved drop destination for a dragged pinned still. */
export type StillDropTarget =
  | { kind: "add" }
  | { kind: "shot"; shotId: string }

/** Visual state exposed to the storyboard grid during an active drag. */
export interface ActiveStoryboardDrag {
  height: number
  initialLeft: number
  initialTop: number
  payload: StoryboardDragPayload
  width: number
}

interface PendingDragSession {
  captureElement: HTMLElement
  height: number
  offsetX: number
  offsetY: number
  payload: StoryboardDragPayload
  pointerId: number
  startX: number
  startY: number
  width: number
}

/** Options for {@link useStoryboardDnd}. */
export interface UseStoryboardDndOptions {
  boardRef: RefObject<HTMLDivElement | null>
  onCancelAnnouncement?: (message: string) => void
  onDropStillOnAdd: (frameUrl: string, stillIndex: number) => void
  onDropStillOnShot: (
    shotId: string,
    frameUrl: string,
    stillIndex: number
  ) => void
  onReorderShot: (fromIndex: number, toIndex: number) => void
}

function setDocumentDragging(active: boolean) {
  if (typeof document === "undefined") return
  if (active) {
    document.documentElement.dataset.storyboardDragging = "true"
  } else {
    delete document.documentElement.dataset.storyboardDragging
  }
}

function isSameShotDropTarget(
  a: ShotDropTarget | null,
  b: ShotDropTarget | null
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.hoverShotId === b.hoverShotId &&
    a.edge === b.edge &&
    a.targetIndex === b.targetIndex
  )
}

function isSameStillDropTarget(
  a: StillDropTarget | null,
  b: StillDropTarget | null
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if (a.kind !== b.kind) return false
  return a.kind === "add" || (b.kind === "shot" && a.shotId === b.shotId)
}

/**
 * React Flow zoom-safe pointer-capture drag-and-drop controller for Step 10 Storyboard.
 *
 * Hit-testing runs against live screen-space `getBoundingClientRect()` coordinates
 * (accurate at any canvas zoom from 0.15x to 1.75x) and the floating preview moves
 * directly via a Portal ref transform so dragging never re-renders the grid per pixel.
 */
export function useStoryboardDnd({
  boardRef,
  onCancelAnnouncement,
  onDropStillOnAdd,
  onDropStillOnShot,
  onReorderShot,
}: UseStoryboardDndOptions) {
  const [activeDrag, setActiveDrag] = useState<ActiveStoryboardDrag | null>(null)
  const [shotDropTarget, setShotDropTarget] = useState<ShotDropTarget | null>(
    null
  )
  const [stillDropTarget, setStillDropTarget] =
    useState<StillDropTarget | null>(null)

  const pendingRef = useRef<PendingDragSession | null>(null)
  const isDraggingRef = useRef(false)
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const shotDropRef = useRef<ShotDropTarget | null>(null)
  const stillDropRef = useRef<StillDropTarget | null>(null)

  function clearSession(releaseCapture = true) {
    const session = pendingRef.current
    if (session && releaseCapture) {
      try {
        if (session.captureElement.hasPointerCapture(session.pointerId)) {
          session.captureElement.releasePointerCapture(session.pointerId)
        }
      } catch {
        // Ignore if pointer capture was already released.
      }
    }
    pendingRef.current = null
    isDraggingRef.current = false
    shotDropRef.current = null
    stillDropRef.current = null
    setDocumentDragging(false)
    setActiveDrag(null)
    setShotDropTarget(null)
    setStillDropTarget(null)
  }

  useWindowKeydown((event) => {
    if (event.key !== "Escape" || !isDraggingRef.current) return
    event.preventDefault()
    event.stopPropagation()
    const payload = pendingRef.current?.payload
    clearSession()
    if (payload?.kind === "shot") {
      onCancelAnnouncement?.(
        `Cancelled moving Shot ${payload.fromIndex + 1}`
      )
    } else if (payload?.kind === "still") {
      onCancelAnnouncement?.(
        `Cancelled dragging Still ${payload.stillIndex + 1}`
      )
    }
  })

  function resolveShotTarget(
    clientX: number,
    clientY: number,
    fromIndex: number
  ): ShotDropTarget | null {
    const board = boardRef.current
    if (!board) return null
    const elements = board.querySelectorAll<HTMLElement>(
      "[data-storyboard-drop-shot]"
    )
    for (const element of elements) {
      const rect = element.getBoundingClientRect()
      if (
        clientX >= rect.left - DROP_HIT_MARGIN_PX &&
        clientX <= rect.right + DROP_HIT_MARGIN_PX &&
        clientY >= rect.top - DROP_HIT_MARGIN_PX &&
        clientY <= rect.bottom + DROP_HIT_MARGIN_PX
      ) {
        const hoverShotId = element.dataset.storyboardDropShot
        const hoverIndex = Number(element.dataset.storyboardShotIndex)
        if (!hoverShotId || !Number.isFinite(hoverIndex)) continue
        const edge: "after" | "before" =
          clientX < rect.left + rect.width / 2 ? "before" : "after"
        const targetIndex = resolveShotDropIndex(fromIndex, hoverIndex, edge)
        if (targetIndex === null) return null
        return { edge, hoverShotId, targetIndex }
      }
    }
    return null
  }

  function resolveStillTarget(
    clientX: number,
    clientY: number
  ): StillDropTarget | null {
    const board = boardRef.current
    if (!board) return null
    const shotElements = board.querySelectorAll<HTMLElement>(
      "[data-storyboard-drop-shot]"
    )
    for (const element of shotElements) {
      const rect = element.getBoundingClientRect()
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        const shotId = element.dataset.storyboardDropShot
        if (shotId) return { kind: "shot", shotId }
      }
    }
    const addElement = board.querySelector<HTMLElement>(
      "[data-storyboard-drop-add]"
    )
    if (addElement) {
      const rect = addElement.getBoundingClientRect()
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return { kind: "add" }
      }
    }
    return null
  }

  function beginDrag(
    event: ReactPointerEvent<HTMLElement>,
    payload: StoryboardDragPayload,
    previewElement: HTMLElement | null
  ) {
    if (event.button !== 0 || pendingRef.current) return
    event.stopPropagation()

    const captureElement = event.currentTarget
    const rect = (previewElement ?? captureElement).getBoundingClientRect()
    try {
      captureElement.setPointerCapture(event.pointerId)
    } catch {
      return
    }

    pendingRef.current = {
      captureElement,
      height: rect.height,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      payload,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      width: rect.width,
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    const session = pendingRef.current
    if (!session || event.pointerId !== session.pointerId) return
    event.stopPropagation()

    if (!isDraggingRef.current) {
      const distance = Math.hypot(
        event.clientX - session.startX,
        event.clientY - session.startY
      )
      if (distance < DRAG_THRESHOLD_PX) return

      isDraggingRef.current = true
      setDocumentDragging(true)
      setActiveDrag({
        height: session.height,
        initialLeft: event.clientX - session.offsetX,
        initialTop: event.clientY - session.offsetY,
        payload: session.payload,
        width: session.width,
      })
    }

    const left = event.clientX - session.offsetX
    const top = event.clientY - session.offsetY
    if (overlayRef.current) {
      overlayRef.current.style.transform = `translate3d(${left}px, ${top}px, 0) scale(1.02)`
    }

    if (session.payload.kind === "shot") {
      const nextTarget = resolveShotTarget(
        event.clientX,
        event.clientY,
        session.payload.fromIndex
      )
      if (!isSameShotDropTarget(shotDropRef.current, nextTarget)) {
        shotDropRef.current = nextTarget
        setShotDropTarget(nextTarget)
      }
    } else {
      const nextTarget = resolveStillTarget(event.clientX, event.clientY)
      if (!isSameStillDropTarget(stillDropRef.current, nextTarget)) {
        stillDropRef.current = nextTarget
        setStillDropTarget(nextTarget)
      }
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>) {
    const session = pendingRef.current
    if (!session || event.pointerId !== session.pointerId) return
    event.stopPropagation()

    const wasDragging = isDraggingRef.current
    const currentShotDrop = shotDropRef.current
    const currentStillDrop = stillDropRef.current
    const payload = session.payload
    clearSession()

    if (!wasDragging) return

    if (payload.kind === "shot" && currentShotDrop) {
      onReorderShot(payload.fromIndex, currentShotDrop.targetIndex)
    } else if (payload.kind === "still" && currentStillDrop) {
      if (currentStillDrop.kind === "shot") {
        onDropStillOnShot(
          currentStillDrop.shotId,
          payload.frameUrl,
          payload.stillIndex
        )
      } else {
        onDropStillOnAdd(payload.frameUrl, payload.stillIndex)
      }
    }
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLElement>) {
    const session = pendingRef.current
    if (!session || event.pointerId !== session.pointerId) return
    clearSession()
  }

  function handleLostPointerCapture(event: ReactPointerEvent<HTMLElement>) {
    const session = pendingRef.current
    if (!session || event.pointerId !== session.pointerId) return
    clearSession(false)
  }

  return {
    activeDrag,
    beginDrag,
    dragHandlers: {
      onLostPointerCapture: handleLostPointerCapture,
      onPointerCancel: handlePointerCancel,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
    },
    overlayRef,
    shotDropTarget,
    stillDropTarget,
  }
}

/** Props for {@link StoryboardDragOverlay}. */
interface StoryboardDragOverlayProps {
  activeDrag: ActiveStoryboardDrag | null
  overlayRef: RefObject<HTMLDivElement | null>
}

/**
 * Screen-space Portal preview rendered while dragging a storyboard shot panel
 * or a pinned still thumbnail. Sized to the grabbed element's live on-screen
 * bounds so it matches the canvas zoom 1:1.
 */
export function StoryboardDragOverlay({
  activeDrag,
  overlayRef,
}: StoryboardDragOverlayProps) {
  if (!activeDrag || typeof document === "undefined") return null

  const { height, initialLeft, initialTop, payload, width } = activeDrag

  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-50 origin-top-left will-change-transform"
      ref={overlayRef}
      style={{
        height,
        transform: `translate3d(${initialLeft}px, ${initialTop}px, 0) scale(1.02)`,
        width,
      }}
    >
      {payload.kind === "shot" ? (
        <div className="flex h-full w-full flex-col overflow-hidden rounded-tile bg-raised outline-2 outline-ring">
          <div className="flex h-8 shrink-0 items-center gap-1.5 px-2.5">
            <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground tabular-nums">
              {String(payload.fromIndex + 1).padStart(2, "0")}
            </span>
            <span className="truncate text-xs text-muted-foreground tabular-nums">
              {payload.timecodeLabel}
            </span>
            <span className="ml-auto text-xs font-medium text-foreground tabular-nums">
              {payload.durationSeconds}s
            </span>
          </div>
          <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-card">
            {payload.frameUrl ? (
              <ProgressiveImage
                alt=""
                height={480}
                sizes="300px"
                src={payload.frameUrl}
                width={854}
              />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
                Empty frame
              </span>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-hidden p-2">
            <p className="line-clamp-3 text-xs leading-5 text-foreground">
              {payload.action.trim() || "Untitled shot"}
            </p>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "relative h-full w-full overflow-hidden rounded-inset bg-card outline-2 outline-ring"
          )}
        >
          <ProgressiveImage
            alt=""
            height={180}
            sizes="120px"
            src={payload.frameUrl}
            width={320}
          />
          <Badge
            className="pointer-events-none absolute top-1 left-1 h-5 px-1.5"
            variant="solid"
          >
            {payload.stillIndex + 1}
          </Badge>
        </div>
      )}
    </div>,
    document.body
  )
}
