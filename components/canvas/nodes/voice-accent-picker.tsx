"use client"

import { type FormEvent, memo, useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { AccentIcon, CheckIcon, CloseIcon, ExpandIcon } from "@/lib/icons"
import {
  VOICE_ACCENT_MAX_LENGTH,
  VOICE_ACCENT_PRESETS,
} from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

/** Props for {@link VoiceAccentPicker}. */
export interface VoiceAccentPickerProps {
  /** Whether the control is disabled (e.g. while a render or audition is busy). */
  disabled?: boolean
  /** Character display label for accessible labels. */
  label: string
  /** Called with the new trimmed accent string, or `""` to reset to Default (match voice). */
  onChange: (accent: string) => void
  /** Currently active voice accent override (`""` when Default / auto). */
  value: string
}

const PRESET_SET: ReadonlySet<string> = new Set(VOICE_ACCENT_PRESETS)

/**
 * Compact per-character voice accent selector rendered inside Step 05 · Video Sheets.
 * Offers curated regional presets plus a custom accent field inside a studio popover,
 * steering both Seed Audio 1.5 auditions and the talking close-up in the video sheet.
 */
export const VoiceAccentPicker = memo(function VoiceAccentPicker({
  disabled = false,
  label,
  onChange,
  value,
}: VoiceAccentPickerProps) {
  const customInputId = useId()
  const [open, setOpen] = useState(false)
  const [customDraft, setCustomDraft] = useState("")

  const normalizedValue = value.trim()
  const hasAccent = normalizedValue.length > 0
  const isCustomAccent = hasAccent && !PRESET_SET.has(normalizedValue)

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen) {
      setCustomDraft(isCustomAccent ? normalizedValue : "")
    }
  }

  function applyAccent(nextAccent: string) {
    onChange(nextAccent.trim())
    setOpen(false)
  }

  function handleCustomSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    applyAccent(customDraft)
  }

  return (
    <div className="nodrag nopan flex shrink-0 items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <AccentIcon aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="truncate">Voice accent</span>
      </span>

      <div className="flex min-w-0 items-center gap-1">
        <Popover onOpenChange={handleOpenChange} open={open}>
          <PopoverTrigger
            render={
              <Button
                aria-label={`Adjust voice accent for ${label} (currently ${hasAccent ? normalizedValue : "Default"})`}
                className="max-w-[200px] gap-1 px-2"
                disabled={disabled}
                size="xs"
                title={
                  hasAccent
                    ? `Voice accent: ${normalizedValue} — click to change`
                    : "Match bound voice accent — click to choose or type an accent"
                }
                variant={hasAccent ? "default" : "raised"}
              />
            }
          >
            <span className="truncate">
              {hasAccent ? normalizedValue : "Default"}
            </span>
            <ExpandIcon
              aria-hidden="true"
              className={cn(
                "size-3 shrink-0 opacity-70 transition-transform duration-150 motion-reduce:transition-none",
                open && "rotate-180"
              )}
            />
          </PopoverTrigger>

          <PopoverContent
            align="end"
            className="nodrag nopan w-80 space-y-2.5"
            side="bottom"
            sideOffset={8}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <AccentIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <PopoverTitle className="truncate">
                  Voice accent · {label}
                </PopoverTitle>
              </div>
              <PopoverClose
                render={
                  <Button
                    aria-label={`Close voice accent picker for ${label}`}
                    size="icon-xs"
                    variant="secondary"
                  />
                }
              >
                <CloseIcon aria-hidden="true" />
              </PopoverClose>
            </div>

            <PopoverDescription>
              Guides both Seed Audio 1.5 auditions and the talking close-up in
              the video sheet (including uploaded voices).
            </PopoverDescription>

            <button
              aria-pressed={!hasAccent}
              className={cn(
                "focus-ring flex w-full cursor-pointer items-center justify-between gap-2 rounded-field px-2.5 py-1.5 text-left text-xs transition-colors",
                !hasAccent
                  ? "bg-raised font-medium text-foreground"
                  : "bg-secondary/75 text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
              onClick={() => applyAccent("")}
              type="button"
            >
              <span>Default (match bound voice)</span>
              {!hasAccent && <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />}
            </button>

            <div
              aria-label={`Preset voice accents for ${label}`}
              className="grid grid-cols-2 gap-1"
              role="group"
            >
              {VOICE_ACCENT_PRESETS.map((preset) => {
                const isSelected = normalizedValue === preset
                return (
                  <button
                    aria-pressed={isSelected}
                    className={cn(
                      "focus-ring flex cursor-pointer items-center justify-between gap-1 rounded-field px-2 py-1.5 text-left text-[11px] leading-3.5 transition-colors",
                      isSelected
                        ? "bg-primary font-medium text-primary-foreground"
                        : "bg-secondary/75 text-foreground hover:bg-accent"
                    )}
                    key={preset}
                    onClick={() => applyAccent(preset)}
                    type="button"
                  >
                    <span className="truncate">{preset}</span>
                    {isSelected && (
                      <CheckIcon
                        aria-hidden="true"
                        className="size-3 shrink-0"
                      />
                    )}
                  </button>
                )
              })}
            </div>

            <form
              className="flex items-center gap-1.5 pt-0.5"
              onSubmit={handleCustomSubmit}
            >
              <label className="sr-only" htmlFor={customInputId}>
                Custom voice accent for {label}
              </label>
              <Input
                className="h-7 rounded-field px-2.5 text-[11px]"
                id={customInputId}
                maxLength={VOICE_ACCENT_MAX_LENGTH}
                onChange={(event) => setCustomDraft(event.target.value)}
                placeholder="Custom accent (e.g. Welsh, Parisian French…)"
                value={customDraft}
              />
              <Button
                className="shrink-0"
                disabled={customDraft.trim().length === 0}
                size="xs"
                type="submit"
                variant="default"
              >
                Apply
              </Button>
            </form>
          </PopoverContent>
        </Popover>

        {hasAccent && (
          <Button
            aria-label={`Reset voice accent for ${label} to default`}
            disabled={disabled}
            onClick={() => onChange("")}
            size="icon-xs"
            title="Reset accent to Default (match bound voice)"
            variant="ghost"
          >
            <CloseIcon aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  )
})
