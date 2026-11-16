import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/** Small label: slot numbers, reference tags, counters and step status. Sentence case, medium weight. */
const badgeVariants = cva(
  "inline-flex shrink-0 items-center gap-1.5 text-xs font-medium tabular-nums [&_svg:not([class*='size-'])]:size-3",
  {
    variants: {
      variant: {
        solid: "h-6 rounded-full bg-primary px-2.5 text-primary-foreground",
        flat: "h-6 rounded-full bg-raised px-2.5 text-foreground",
        quiet: "h-6 rounded-full bg-secondary px-2.5 text-muted-foreground",
        plain: "text-muted-foreground",
        overlay: "h-6 rounded-full bg-media/60 px-2.5 text-hud-foreground backdrop-blur-xs",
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
