import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/**
 * The only button style in the studio. Every control is a pill with the same
 * 12px medium-weight type, the same 150ms press, and the same focus halo. Variants differ by tone
 * alone: there are no borders, and hover steps to the next tone (`accent` for
 * surfaces, `primary-hover` for solid buttons) instead of fading the element.
 * `raised` rests on `card`, so it stays visible on both cards and `secondary` tiles.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-[background-color,color,scale] duration-150 select-none focus-ring active:scale-97 disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        raised:
          "bg-card text-card-foreground hover:bg-accent aria-expanded:bg-accent",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
        ghost:
          "text-muted-foreground hover:bg-secondary hover:text-foreground aria-expanded:bg-secondary aria-expanded:text-foreground",
        signal: "bg-signal text-signal-foreground hover:bg-signal-hover",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20",
      },
      size: {
        xs: "h-6 px-2.5",
        sm: "h-7 px-3",
        default:
          "h-9 px-4 has-data-[slot=button-bubble]:justify-between has-data-[slot=button-bubble]:pr-1.5",
        lg: "h-10 px-4 has-data-[slot=button-bubble]:justify-between has-data-[slot=button-bubble]:pr-2 [&_svg:not([class*='size-'])]:size-4",
        "icon-xs": "size-6",
        "icon-sm": "size-7",
        icon: "size-9",
        "icon-lg": "size-10 [&_svg:not([class*='size-'])]:size-4",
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
 * Its inset equals the button's padding on every side, so it sits concentric
 * with the pill. Only meaningful inside a `default` variant button.
 */
function ButtonBubble({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-signal text-signal-foreground",
        className
      )}
      data-slot="button-bubble"
      {...props}
    />
  )
}

export { Button, ButtonBubble, buttonVariants }
export type { ButtonProps }
