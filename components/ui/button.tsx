import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/**
 * The only button style in the studio. Every control is a pill or a perfect
 * circle with the same 12px medium-weight type, the same 150ms press, and a
 * focus halo that matches its surface (ink on grey tiles, white on the dark
 * frame). Variants differ by tone alone: there are no borders, and hover steps
 * to the next tone instead of fading the element.
 *
 * - `default` is the solid ink pill: primary actions and submit buttons.
 * - `raised` is the near-white chip, readable over grey tiles and media.
 * - `hud` / `hud-active` live on the dark frame chrome (dock, zoom pill).
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-[background-color,color,scale] duration-150 motion-reduce:transition-none select-none active:scale-97 disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover focus-ring",
        raised: "bg-raised text-foreground hover:bg-accent focus-ring",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-accent aria-expanded:bg-accent focus-ring",
        ghost:
          "text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground focus-ring",
        hud: "text-hud-foreground/55 hover:bg-white/8 hover:text-hud-foreground aria-expanded:bg-white/8 aria-expanded:text-hud-foreground focus-ring-hud",
        "hud-active": "bg-hud-active text-hud-foreground focus-ring-hud",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/15 focus-ring",
      },
      size: {
        xs: "h-6 px-2.5",
        sm: "h-7 px-3 has-data-[slot=button-bubble]:justify-between has-data-[slot=button-bubble]:pr-1",
        default:
          "h-8 px-3.5 has-data-[slot=button-bubble]:justify-between has-data-[slot=button-bubble]:pr-1",
        lg: "h-9 px-4 has-data-[slot=button-bubble]:justify-between has-data-[slot=button-bubble]:pr-1.5 [&_svg:not([class*='size-'])]:size-4",
        "icon-xs": "size-6",
        "icon-sm": "size-7",
        icon: "size-8",
        "icon-lg": "size-9 [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/** Props for {@link Button}. */
type ButtonProps = ButtonPrimitive.Props & VariantProps<typeof buttonVariants>

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      className={cn(buttonVariants({ variant, size }), className)}
      data-slot="button"
      {...props}
    />
  )
}

/**
 * Trailing circle that makes a primary action feel directional (`Stage scene ↗`).
 * A white disc with an ink glyph, concentric with the pill on every side.
 * Only meaningful inside a `default` variant button.
 */
function ButtonBubble({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-foreground text-primary",
        className
      )}
      data-slot="button-bubble"
      {...props}
    />
  )
}

export { Button, ButtonBubble, buttonVariants }
export type { ButtonProps }
