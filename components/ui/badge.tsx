import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/**
 * Small mono label: slot numbers, reference tags, counters and step status.
 * `type-label` is the single source of the label type style.
 */
const badgeVariants = cva(
  "type-label inline-flex shrink-0 items-center gap-1.5 [&_svg:not([class*='size-'])]:size-3",
  {
    variants: {
      variant: {
        solid: "h-6 rounded-full bg-primary px-2.5 text-primary-foreground",
        flat: "h-6 rounded-full bg-card px-2.5 text-foreground",
        quiet: "h-6 rounded-full bg-secondary px-2.5 text-muted-foreground",
        signal: "h-6 rounded-full bg-signal px-2.5 text-signal-foreground",
        plain: "text-muted-foreground",
      },
    },
    defaultVariants: { variant: "flat" },
  }
)

/** Props for {@link Badge}. */
type BadgeProps = ComponentProps<"span"> & VariantProps<typeof badgeVariants>

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      className={cn(badgeVariants({ variant }), className)}
      data-slot="badge"
      {...props}
    />
  )
}

export { Badge, badgeVariants }
export type { BadgeProps }
