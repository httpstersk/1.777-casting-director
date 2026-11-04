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
  /** 1–10. Values outside that range fall back to the wide line field. */
  variantId: number
}

const NUMPAD_CODE_TO_VARIANT_ID: Record<string, number> = {
  Numpad1: 1,
  Numpad2: 2,
  Numpad3: 3,
  Numpad4: 4,
  Numpad5: 5,
  Numpad6: 6,
  Numpad7: 7,
  Numpad8: 8,
  Numpad9: 9,
  Numpad0: 10,
}

function whiteMix(percent: number): string {
  return `color-mix(in oklab, white ${percent}%, transparent)`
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
 * Numpad 1–9 select variants 1–9. Numpad 0 selects variant 10.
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
 * Resolves a numpad digit to a canvas background variant id.
 *
 * Returns `undefined` when the event is not a numpad digit, including when
 * Num Lock is off and the key reports an arrow or navigation key instead.
 *
 * @param code - `KeyboardEvent.code` (`Numpad0`–`Numpad9`).
 * @param key - `KeyboardEvent.key`. Must be `"0"`–`"9"`.
 */
export function canvasBackgroundVariantIdFromNumpad(
  code: string,
  key: string
): number | undefined {
  if (key.length !== 1 || key < "0" || key > "9") return undefined
  return NUMPAD_CODE_TO_VARIANT_ID[code]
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
