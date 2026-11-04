import { cn } from "@/lib/utils"

/** Props for {@link LiveDot}. */
interface LiveDotProps {
  className?: string
  /** Accessible name. Omit when a visible label already says what is running. */
  label?: string
  size?: "md" | "sm"
}

/**
 * The studio's one "something is running" indicator: a pulsing signal-yellow
 * dot. Every busy state (step headers, tiles, inputs, placeholders) uses this,
 * so live work always looks the same.
 */
function LiveDot({ className, label, size = "md" }: LiveDotProps) {
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn(
        "shrink-0 rounded-full bg-signal motion-safe:animate-pulse",
        size === "md" ? "size-2" : "size-1.5",
        className
      )}
      role={label ? "img" : undefined}
    />
  )
}

export { LiveDot }
