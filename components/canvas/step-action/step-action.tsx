"use client"

import type { ReactNode } from "react"

import { Button, ButtonBubble, type ButtonProps } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

/** Props for {@link StepAction}. */
export interface StepActionProps extends Omit<ButtonProps, "size" | "variant"> {
  /** Label while `isLoading`; falls back to the idle label. */
  loadingLabel?: string
  /** Glyph in the trailing circle. Swapped for a spinner while loading. */
  icon: ReactNode
  /** Keeps full contrast, shimmers the label and orbits a border beam. */
  isLoading?: boolean
  /** `primary` is full width and sits at the bottom of a node; `compact` is an inline pill. */
  size?: "compact" | "primary"
  /** Tone of the pill. Primary actions use `default`. */
  variant?: "default" | "raised" | "secondary"
}

/**
 * The one action button of every pipeline step: label on the left, icon in a
 * trailing circle on the right. The label and icon change per action; the
 * composition never does.
 */
export function StepAction({
  children,
  className,
  disabled,
  icon,
  isLoading = false,
  loadingLabel,
  size = "primary",
  type = "button",
  variant = "default",
  ...props
}: StepActionProps) {
  const isPrimary = size === "primary"
  const bubbleTone = isLoading
    ? "bg-raised text-foreground"
    : variant !== "default" && "bg-primary text-primary-foreground"

  return (
    <Button
      aria-busy={isLoading || undefined}
      className={cn(
        isPrimary && "w-full",
        isLoading &&
          "generating-border bg-secondary text-foreground disabled:opacity-100",
        className
      )}
      disabled={disabled}
      size={isPrimary ? "lg" : "sm"}
      type={type}
      variant={variant}
      {...props}
    >
      <span className={cn(isLoading && "text-shimmer")}>
        {isLoading ? (loadingLabel ?? children) : children}
      </span>
      <ButtonBubble className={cn(!isPrimary && "size-5", bubbleTone)}>
        {isLoading ? <Spinner size="xs" /> : icon}
      </ButtonBubble>
    </Button>
  )
}

/** Bottom row of a node or step group. Several actions share its width. */
export function StepActionBar({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "nodrag nopan mt-auto flex shrink-0 gap-2 *:flex-1",
        className
      )}
      {...props}
    />
  )
}
