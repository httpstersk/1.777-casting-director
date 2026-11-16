"use client"

import { Background, BackgroundVariant } from "@xyflow/react"
import { memo } from "react"

/** One stacked React Flow pattern layer. */
interface CanvasBackgroundLayer {
  color: string
  gap: number | [number, number]
  lineWidth?: number
  size?: number
  variant: BackgroundVariant
}

/** A named decorative field made of one or two pattern layers. */
interface CanvasBackgroundVariant {
  label: string
  layers: readonly CanvasBackgroundLayer[]
}

interface CanvasBackgroundProps {
  /** 1–10. Values outside that range fall back to the default grid field. */
  variantId: number
}

function whiteMix(percent: number): string {
  return `color-mix(in oklab, var(--grid-ink) ${percent}%, transparent)`
}

function lines(
  gap: number | [number, number],
  percent: number
): CanvasBackgroundLayer {
  return {
    color: whiteMix(percent),
    gap,
    lineWidth: 1,
    variant: BackgroundVariant.Lines,
  }
}

function dots(
  gap: number,
  size: number,
  percent: number
): CanvasBackgroundLayer {
  return {
    color: whiteMix(percent),
    gap,
    size,
    variant: BackgroundVariant.Dots,
  }
}

function crosses(
  gap: number,
  size: number,
  percent: number
): CanvasBackgroundLayer {
  return {
    color: whiteMix(percent),
    gap,
    lineWidth: 1,
    size,
    variant: BackgroundVariant.Cross,
  }
}

/**
 * Shift + P cycles through these in order, wrapping back to the first.
 * Variant 1 is the default grid-paper field: fine minor lines with a
 * stronger line every fifth.
 */
const CANVAS_BACKGROUND_VARIANTS: readonly CanvasBackgroundVariant[] = [
  { label: "Grid", layers: [lines(24, 5), lines(120, 9)] },
  { label: "Field", layers: [lines(160, 8)] },
  { label: "Drafting", layers: [lines(40, 4), lines(160, 9)] },
  { label: "Matrix", layers: [dots(22, 1, 10)] },
  { label: "Dust", layers: [dots(48, 1.4, 8)] },
  { label: "Ruled", layers: [lines([160, 36], 7)] },
  { label: "Marks", layers: [crosses(32, 6, 7)] },
  { label: "Register", layers: [crosses(96, 16, 8)] },
  { label: "Plot", layers: [lines(64, 5), dots(64, 1.3, 10)] },
  { label: "Stipple", layers: [dots(18, 0.8, 8)] },
]

/**
 * Returns the variant id that follows `variantId`, wrapping from the last
 * variant back to the first. Out-of-range ids restart at variant 1.
 *
 * @param variantId - Current 1-based variant id.
 * @returns Next 1-based variant id.
 */
export function nextCanvasBackgroundVariantId(variantId: number): number {
  const count = CANVAS_BACKGROUND_VARIANTS.length
  if (variantId < 1 || variantId > count) return 1
  return (variantId % count) + 1
}

/**
 * Subtle field behind the pipeline canvas. Strokes are white at low alpha on
 * the dark frame, and each pattern pans and zooms with the viewport.
 */
export const CanvasBackground = memo(function CanvasBackground({
  variantId,
}: CanvasBackgroundProps) {
  const variant =
    CANVAS_BACKGROUND_VARIANTS[variantId - 1] ?? CANVAS_BACKGROUND_VARIANTS[0]

  return (
    <>
      {variant.layers.map((layer, index) => (
        <Background
          color={layer.color}
          gap={layer.gap}
          id={`canvas-bg-${variant.label}-${index}`}
          key={`${variant.label}-${index}`}
          lineWidth={layer.lineWidth}
          size={layer.size}
          variant={layer.variant}
        />
      ))}
    </>
  )
})
