"use client"

import {
  CollapseViewIcon,
  ExpandViewIcon,
  MoveToolIcon,
  RedoIcon,
  RotateToolIcon,
  ScaleToolIcon,
  SnapIcon,
  UndoIcon,
} from "@/lib/icons"
import { cn } from "@/lib/utils"

import { HudButton } from "./previz-hud"
import type { PrevizSpace, PrevizTool } from "./previz-types"

interface PrevizToolbarProps {
  canRedo: boolean
  canUndo: boolean
  isFocus: boolean
  isScaleDisabled: boolean
  isSnapOn: boolean
  onFocusToggle: () => void
  onRedo: () => void
  onSnapToggle: () => void
  onSpaceToggle: () => void
  onToolChange: (tool: PrevizTool) => void
  onUndo: () => void
  space: PrevizSpace
  tool: PrevizTool
}

function Divider() {
  return <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-white/15" />
}

/** The pill at the top of the viewport: tool, gizmo axes, snapping, undo and redo, and focus mode. */
export function PrevizToolbar({
  canRedo,
  canUndo,
  isFocus,
  isScaleDisabled,
  isSnapOn,
  onFocusToggle,
  onRedo,
  onSnapToggle,
  onSpaceToggle,
  onToolChange,
  onUndo,
  space,
  tool,
}: PrevizToolbarProps) {
  return (
    <div
      className={cn(
        "absolute top-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-hud p-1"
      )}
      role="toolbar"
    >
      <HudButton
        isActive={tool === "move"}
        label="Move"
        onClick={() => onToolChange("move")}
        shortcut="W"
      >
        <MoveToolIcon aria-hidden="true" />
      </HudButton>
      <HudButton
        isActive={tool === "rotate"}
        label="Rotate"
        onClick={() => onToolChange("rotate")}
        shortcut="E"
      >
        <RotateToolIcon aria-hidden="true" />
      </HudButton>
      <HudButton
        disabled={isScaleDisabled}
        isActive={tool === "scale"}
        label="Scale"
        onClick={() => onToolChange("scale")}
        shortcut="R"
      >
        <ScaleToolIcon aria-hidden="true" />
      </HudButton>

      <Divider />

      <HudButton
        label={space === "world" ? "Axes follow the world" : "Axes follow the object"}
        onClick={onSpaceToggle}
        shortcut="X"
        size="sm"
      >
        {space === "world" ? "World" : "Object"}
      </HudButton>
      <HudButton
        isActive={isSnapOn}
        label="Snap to 0.25 m, 15°, 0.1× (hold Shift to flip)"
        onClick={onSnapToggle}
      >
        <SnapIcon aria-hidden="true" />
      </HudButton>

      <Divider />

      <HudButton
        disabled={!canUndo}
        label="Undo"
        onClick={onUndo}
        shortcut="⌘Z"
      >
        <UndoIcon aria-hidden="true" />
      </HudButton>
      <HudButton
        disabled={!canRedo}
        label="Redo"
        onClick={onRedo}
        shortcut="⇧⌘Z"
      >
        <RedoIcon aria-hidden="true" />
      </HudButton>

      <Divider />

      <HudButton
        label={isFocus ? "Leave focus mode" : "Focus mode"}
        onClick={onFocusToggle}
        shortcut="M"
      >
        {isFocus ? (
          <CollapseViewIcon aria-hidden="true" />
        ) : (
          <ExpandViewIcon aria-hidden="true" />
        )}
      </HudButton>
    </div>
  )
}
