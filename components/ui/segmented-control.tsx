"use client"

import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { cva, type VariantProps } from "class-variance-authority"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

const segmentedControlGroupVariants = cva(
  "flex items-center gap-0.5 rounded-full transition-opacity data-disabled:pointer-events-none data-disabled:opacity-40",
  {
    defaultVariants: {
      size: "default",
      variant: "hud",
    },
    variants: {
      size: {
        default: "p-1",
        sm: "p-0.5",
        xs: "p-0.5",
      },
      variant: {
        hud: "bg-hud",
        raised: "bg-raised",
        surface: "bg-secondary",
      },
    },
  }
)

const segmentedControlItemVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-[background-color,color,scale] duration-150 select-none active:scale-97 data-disabled:cursor-not-allowed motion-reduce:transition-none",
  {
    defaultVariants: {
      size: "default",
      variant: "hud",
    },
    variants: {
      size: {
        default: "min-h-7 min-w-7 px-3",
        sm: "min-h-7 min-w-7 px-2.5",
        xs: "h-5 min-w-5 px-2",
      },
      variant: {
        hud: "text-hud-foreground/55 hover:text-hud-foreground focus-ring-hud data-checked:bg-hud-active data-checked:text-hud-foreground",
        raised:
          "text-foreground/65 hover:text-foreground focus-ring data-checked:bg-primary data-checked:text-primary-foreground",
        surface:
          "text-muted-foreground hover:text-foreground focus-ring data-checked:bg-primary data-checked:text-primary-foreground",
      },
    },
  }
)

/** One selectable segment of a {@link SegmentedControl}. */
export interface SegmentedControlOption<Value extends string> {
  /** Optional leading icon rendered next to the label. */
  icon?: ReactNode
  /** Text rendered inside the segment. */
  label: string
  /** Optional tooltip for the segment. */
  title?: string
  /** Value reported when the segment is selected. */
  value: Value
}

type SegmentedControlAccessibleName =
  | {
      /** Accessible name when no visible label is paired with the control. */
      "aria-label": string
      "aria-labelledby"?: never
    }
  | {
      "aria-label"?: never
      /** ID of the visible label naming the control. */
      "aria-labelledby": string
    }

/** Props for {@link SegmentedControl}. */
export type SegmentedControlProps<Value extends string> =
  SegmentedControlAccessibleName &
    VariantProps<typeof segmentedControlGroupVariants> & {
      className?: string
      /** Disables interaction and dims the whole control. */
      disabled?: boolean
      /** Optional extra classes applied to each segment pill. */
      itemClassName?: string
      /** Called with the newly selected value. */
      onValueChange: (value: Value) => void
      /** Segments in display order. */
      options: readonly SegmentedControlOption<Value>[]
      /** Currently selected value. */
      value: Value
    }

/**
 * Pill-shaped segmented control built on Base UI's `RadioGroup`: one tab stop,
 * arrow keys move between segments, and the checked segment fills with its
 * variant's active tone.
 *
 * - `hud` lives on the dark floating frame chrome (top bar).
 * - `raised` sits directly on a grey `studio-tile` (`bg-secondary`).
 * - `surface` sits on `bg-raised` or `bg-card` surfaces (e.g. Director toolbar, step group header).
 */
export function SegmentedControl<Value extends string>({
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  disabled = false,
  itemClassName,
  onValueChange,
  options,
  size = "default",
  value,
  variant = "hud",
}: SegmentedControlProps<Value>) {
  return (
    <RadioGroup
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={cn(segmentedControlGroupVariants({ size, variant }), className)}
      disabled={disabled}
      onValueChange={(nextValue) => onValueChange(nextValue as Value)}
      value={value}
    >
      {options.map((option) => (
        <Radio.Root
          className={cn(
            segmentedControlItemVariants({ size, variant }),
            itemClassName
          )}
          key={option.value}
          title={option.title}
          value={option.value}
        >
          {option.icon}
          {option.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
