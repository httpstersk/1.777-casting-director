import { cn } from "@/lib/utils"

/** Props for {@link Spinner}. */
export interface SpinnerProps {
  className?: string
  /**
   * Accessible name for standalone busy indicators (renders semantic indeterminate
   * `<progress>`). Omit when adjacent visible text already announces what is running.
   */
  label?: string
  size?: "md" | "sm" | "xs"
}

const SIZE_CLASSES: Record<NonNullable<SpinnerProps["size"]>, string> = {
  md: "[--size:14px] [--thickness:1.75px]",
  sm: "[--size:12px] [--thickness:1.5px]",
  xs: "[--size:10px] [--thickness:1.5px]",
}

/**
 * Monochrome indeterminate conic-arc ring that inherits `currentColor` from its
 * surface (tiles, solid badges, HUD pills, submit buttons) and slows gently
 * when `prefers-reduced-motion: reduce` is enabled.
 */
function Spinner({ className, label, size = "md" }: SpinnerProps) {
  const classes = cn("loading-spinner", SIZE_CLASSES[size], className)

  if (label) {
    return <progress aria-label={label} className={classes} />
  }

  return <span aria-hidden="true" className={classes} />
}

export { Spinner }
