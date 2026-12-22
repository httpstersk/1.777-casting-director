"use client"

import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { type ReactNode, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { CheckIcon, CloseIcon, ExpandIcon } from "@/lib/icons"
import { cn } from "@/lib/utils"

/** One selectable option rendered inside a {@link HudPickerPopover}. */
export interface HudPickerOption<Value extends string> {
  /** Optional quiet pill tag displayed beside the option label (e.g. "Default", "Ready"). */
  badge?: string
  /** Optional quiet text aligned to the right of the label (e.g. a balance). */
  aside?: string
  /** Whether the badge reflects an error/unavailable state. */
  badgeTone?: "destructive" | "quiet"
  /** Concise capability or status line shown beneath the label. */
  description: string
  /** Why the option cannot be chosen. Setting it disables the option and shows the reason. */
  disabledReason?: string
  /** Optional leading icon rendered beside the option label. */
  icon?: ReactNode
  /** Primary display name of the model or provider. */
  label: string
  /** Optional monospace technical detail (e.g. fal.ai endpoint id). */
  meta?: string
  /** Stable identifier reported when selected. */
  value: Value
}

/** Props for {@link HudPickerPopover}. */
export interface HudPickerPopoverProps<Value extends string> {
  /** Accessible name for the trigger button and radio group. */
  ariaLabel: string
  /** Short category word shown quietly before the active value (e.g. "Agent", "Image", "Video"). */
  categoryLabel: string
  /** One-sentence description shown at the top of the popover. */
  description?: string
  /** Optional footer slot rendered beneath the options list (e.g. external model link). */
  footer?: ReactNode
  /** Shows a red status dot on the trigger when the active selection needs attention. */
  hasAlert?: boolean
  /** Quiet detail rendered after the active label, such as a balance. */
  activeDetail?: string
  /** Accessible/tooltip explanation when `hasAlert` is true. */
  alertMessage?: string
  /** Leading hairline icon rendered in the trigger and popover header. */
  icon: ReactNode
  /** Active option display label rendered inside the HUD trigger. */
  activeLabel: string
  /** Called whenever the popover opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Called when the user chooses a different option. */
  onValueChange: (value: Value) => void
  /** Ordered list of selectable options. */
  options: readonly HudPickerOption<Value>[]
  /** Optional scope badge shown beside the popover title (e.g. "Steps 07 · 10"). */
  scopeBadge?: string
  /** Heading shown inside the popover. */
  title: string
  /** Native tooltip shown on trigger hover. */
  triggerTitle: string
  /** Currently selected value. */
  value: Value
}

/**
 * Compact, labeled HUD trigger and studio popover picker designed to sit
 * inside the top-right 36px HUD pill bar.
 *
 * Keeps the canvas bar crisp and scannable (icon + quiet category label +
 * active value + chevron) while giving each model or provider room for
 * capabilities, status, and endpoints inside a concentric tonal popover.
 */
export function HudPickerPopover<Value extends string>({
  activeDetail,
  activeLabel,
  alertMessage,
  ariaLabel,
  categoryLabel,
  description,
  footer,
  hasAlert = false,
  icon,
  onOpenChange,
  onValueChange,
  options,
  scopeBadge,
  title,
  triggerTitle,
  value,
}: HudPickerPopoverProps<Value>) {
  const [open, setOpen] = useState(false)

  return (
    <div className="relative flex items-center">
      <Popover
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          onOpenChange?.(nextOpen)
        }}
        open={open}
      >
        <PopoverTrigger
          render={
            <Button
              aria-label={
                activeDetail ? triggerTitle : `${ariaLabel}, ${activeLabel}`
              }
              className="group gap-1.5 px-1.5 data-[popup-open]:bg-hud-active data-[popup-open]:text-hud-foreground @min-[460px]:px-2.5"
              size="sm"
              title={triggerTitle}
              variant="hud"
            />
          }
        >
          <span className="inline-flex shrink-0 items-center text-hud-foreground/60 transition-colors duration-150 group-hover:text-hud-foreground/90 group-data-[popup-open]:text-hud-foreground">
            {icon}
          </span>
          <span className="hidden font-normal text-hud-foreground/65 @min-[680px]:@max-[960px]:inline @min-[1240px]:inline">
            {categoryLabel}
          </span>
          <span className="hidden max-w-28 truncate font-medium text-hud-foreground @min-[960px]:inline">
            {activeLabel}
          </span>
          {activeDetail && (
            <span className="hidden text-hud-foreground/75 tabular-nums @min-[960px]:inline">
              {activeDetail}
            </span>
          )}
          <ExpandIcon
            aria-hidden="true"
            className="hidden size-3 shrink-0 text-hud-foreground/60 transition-transform duration-150 group-data-[popup-open]:rotate-180 group-data-[popup-open]:text-hud-foreground/75 motion-reduce:transition-none @min-[460px]:block"
          />
        </PopoverTrigger>

        <PopoverContent
          align="end"
          className="w-80 space-y-2.5"
          side="bottom"
          sideOffset={10}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 items-center text-muted-foreground">
                {icon}
              </span>
              <PopoverTitle className="truncate">{title}</PopoverTitle>
              {scopeBadge && <Badge variant="quiet">{scopeBadge}</Badge>}
            </div>

            <PopoverClose
              render={
                <Button
                  aria-label={`Close ${title.toLowerCase()} picker`}
                  size="icon-xs"
                  variant="secondary"
                />
              }
            >
              <CloseIcon aria-hidden="true" />
            </PopoverClose>
          </div>

          {description && (
            <PopoverDescription>{description}</PopoverDescription>
          )}

          <RadioGroup
            aria-label={ariaLabel}
            className="flex flex-col gap-1.5"
            onValueChange={(nextValue) => onValueChange(nextValue as Value)}
            value={value}
          >
            {options.map((option) => {
              return (
                <Radio.Root
                  disabled={option.disabledReason !== undefined}
                  className={cn(
                    "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55 data-[disabled]:hover:bg-secondary/75 data-[disabled]:active:scale-100",
                    "group/radio flex w-full cursor-pointer flex-col gap-1 rounded-field bg-secondary/75 px-2.5 py-2 text-left text-foreground focus-ring transition-[background-color,color,scale] duration-150 hover:bg-accent active:scale-98 data-[checked]:bg-raised motion-reduce:transition-none"
                  )}
                  key={option.value}
                  onClick={() => setOpen(false)}
                  value={option.value}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {option.icon && (
                        <span className="inline-flex shrink-0 items-center text-foreground/80">
                          {option.icon}
                        </span>
                      )}
                      <span className="truncate text-xs font-medium text-foreground">
                        {option.label}
                      </span>
                      {option.badge && (
                        <span
                          className={cn(
                            "inline-flex h-5 shrink-0 items-center rounded-full px-2 text-xs font-medium",
                            option.badgeTone === "destructive"
                              ? "bg-destructive/10 text-destructive"
                              : "bg-card text-muted-foreground group-data-[checked]/radio:bg-secondary"
                          )}
                        >
                          {option.badge}
                        </span>
                      )}
                    </div>

                    {option.aside && (
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
                        {option.aside}
                      </span>
                    )}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-accent transition-colors duration-150 group-data-[checked]/radio:bg-primary group-data-[checked]/radio:text-primary-foreground"
                      )}
                    >
                      <CheckIcon className="invisible size-2.5 group-data-[checked]/radio:visible" />
                    </span>
                  </div>

                  <p className="text-xs leading-4 text-muted-foreground">
                    {option.disabledReason ?? option.description}
                  </p>

                  {option.meta && (
                    <p className="truncate font-mono text-xs leading-4 text-muted-foreground/70">
                      {option.meta}
                    </p>
                  )}
                </Radio.Root>
              )
            })}
          </RadioGroup>

          {footer}
        </PopoverContent>
      </Popover>

      {hasAlert && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 size-1.5 rounded-full bg-destructive"
            title={alertMessage}
          />
          {alertMessage && <span className="sr-only">({alertMessage})</span>}
        </>
      )}
    </div>
  )
}
