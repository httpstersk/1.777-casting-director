"use client"

import { NumberField } from "@base-ui/react/number-field"
import { useState } from "react"

interface PrevizNumberFieldProps {
  "aria-label": string
  disabled?: boolean
  /** Short prefix inside the field; dragging it scrubs the value. */
  label: string
  max?: number
  min?: number
  /** Called once the user finishes: Enter, blur, an arrow key, or the end of a scrub. */
  onCommit: (value: number) => void
  step?: number
  value: number
}

/**
 * A number on the dark HUD: type it, step it with the arrow keys (Shift for
 * ten times as much), or drag its prefix. Edits show in the field while they
 * happen but only reach the world when they are committed, so one change is one
 * undo step.
 */
export function PrevizNumberField({
  "aria-label": ariaLabel,
  disabled,
  label,
  max,
  min,
  onCommit,
  step = 0.1,
  value,
}: PrevizNumberFieldProps) {
  const [draft, setDraft] = useState<number | null>(null)

  return (
    <NumberField.Root
      className="min-w-0 flex-1"
      disabled={disabled}
      format={{ maximumFractionDigits: 2 }}
      largeStep={step * 10}
      max={max}
      min={min}
      onValueChange={setDraft}
      onValueCommitted={(next) => {
        setDraft(null)
        if (next !== null && Math.abs(next - value) > 1e-6) onCommit(next)
      }}
      smallStep={step / 10}
      step={step}
      value={draft ?? value}
    >
      <div className="flex h-7 items-center rounded-full bg-white/8 pl-2.5 transition-colors focus-within:bg-white/14 has-disabled:opacity-40">
        <NumberField.ScrubArea className="cursor-ew-resize pr-1.5 text-xs text-hud-foreground/55 select-none">
          <span aria-hidden="true">{label}</span>
        </NumberField.ScrubArea>
        <NumberField.Input
          aria-label={ariaLabel}
          className="h-full w-full min-w-0 bg-transparent pr-2.5 text-right text-xs tabular-nums text-hud-foreground outline-none"
        />
      </div>
    </NumberField.Root>
  )
}
