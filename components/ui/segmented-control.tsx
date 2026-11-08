"use client"

import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"

import { cn } from "@/lib/utils"

/** One selectable segment of a {@link SegmentedControl}. */
export interface SegmentedControlOption<Value extends string> {
  /** Text rendered inside the segment. */
  label: string
  /** Optional tooltip for the segment. */
  title?: string
  /** Value reported when the segment is selected. */
  value: Value
}

/** Props for {@link SegmentedControl}. */
export interface SegmentedControlProps<Value extends string> {
  /** Accessible name for the whole control. */
  "aria-label": string
  className?: string
  /** Called with the newly selected value. */
  onValueChange: (value: Value) => void
  /** Segments in display order. */
  options: readonly SegmentedControlOption<Value>[]
  /** Currently selected value. */
  value: Value
}

/**
 * A pill-shaped segmented control on the dark HUD chrome, built on Base UI's
 * RadioGroup: one tab stop, arrow keys move between segments, and the checked
 * segment fills with the active tone. The fill is a per-segment background
 * transition (150ms, matching the dock buttons) rather than a moving
 * indicator, so there is nothing to measure or animate under reduced motion.
 */
export function SegmentedControl<Value extends string>({
  "aria-label": ariaLabel,
  className,
  onValueChange,
  options,
  value,
}: SegmentedControlProps<Value>) {
  return (
    <RadioGroup
      aria-label={ariaLabel}
      className={cn(
        "flex items-center gap-0.5 rounded-full bg-hud p-1",
        className
      )}
      onValueChange={(nextValue) => onValueChange(nextValue as Value)}
      value={value}
    >
      {options.map((option) => (
        <Radio.Root
          className={cn(
            "inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-full px-3 text-xs font-medium whitespace-nowrap text-hud-foreground/55 transition-[background-color,color] duration-150 select-none hover:text-hud-foreground focus-ring-hud data-checked:bg-hud-active data-checked:text-hud-foreground motion-reduce:transition-none"
          )}
          key={option.value}
          title={option.title}
          value={option.value}
        >
          {option.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
