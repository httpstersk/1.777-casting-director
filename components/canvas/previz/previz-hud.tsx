"use client"

import { Button, type ButtonProps } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/** Props for {@link HudButton}. */
export interface HudButtonProps extends Omit<ButtonProps, "size" | "variant"> {
  /** Lit while a tool or switch is on. Leave out for a plain action. */
  isActive?: boolean
  /** Accessible name, and the first line of the tooltip. */
  label: string
  /** Key that does the same, shown in the tooltip. */
  shortcut?: string
  size?: "icon-sm" | "sm"
}

/** A button on the dark HUD of the previz viewport, with its name and key in a tooltip. */
export function HudButton({
  isActive,
  label,
  shortcut,
  size = "icon-sm",
  ...props
}: HudButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            aria-pressed={isActive}
            size={size}
            variant={isActive ? "hud-active" : "hud"}
            {...props}
          />
        }
      />
      <TooltipContent side="bottom">
        {label}
        {shortcut && (
          <kbd
            className="rounded-full bg-foreground/10 px-1.5 text-xs tabular-nums"
            data-slot="kbd"
          >
            {shortcut}
          </kbd>
        )}
      </TooltipContent>
    </Tooltip>
  )
}
