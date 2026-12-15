"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAtom } from "jotai"
import { type FormEvent, memo, useId, useRef, useState } from "react"

import { Badge } from "@/components/ui/badge"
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
import {
  clearFalApiKey,
  falKeyQueryOptions,
  type FalKeyStatus,
  saveFalApiKey,
} from "@/lib/api/casting-api"
import { castingQueryKeys } from "@/lib/api/query-keys"
import { falKeyPopoverOpenAtom } from "@/lib/atoms"
import { FAL_KEYS_URL } from "@/lib/fal-links"
import { CloseIcon, HideIcon, ProceedIcon, ShowIcon } from "@/lib/icons"
import { FAL_API_KEY_MAX_LENGTH } from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

import { FalLogo } from "./provider-logos"

const INVALID_KEY_CHARS = /[\u0000-\u0020\u007F]/

function formatFalTooltip(status?: FalKeyStatus): string {
  if (!status) return "Configure fal.ai API key"
  if (status.source === "ui") {
    return status.maskedKey
      ? `fal API (saved locally · ${status.maskedKey})`
      : "fal API (saved locally)"
  }
  if (status.source === "env") {
    return status.maskedKey
      ? `fal API (from server env · ${status.maskedKey})`
      : "fal API (from server env)"
  }
  return "Add your fal.ai API key to enable image, 3D, and video generation"
}

function formatFalBadgeLabel(status?: FalKeyStatus): string {
  if (!status) return "Checking"
  if (status.source === "ui") return "Saved"
  if (status.source === "env") return "Env"
  return "Not set"
}

function formatFalDescription(status?: FalKeyStatus): string {
  if (status?.source === "ui") {
    const suffix = status.hasEnvKey
      ? " Removing it falls back to FAL_API_KEY from the server environment."
      : ""
    return `Active key ${status.maskedKey ?? "••••"} is saved locally on this server and never sent back to the browser.${suffix}`
  }

  if (status?.source === "env") {
    return `Using FAL_API_KEY from the server environment (${status.maskedKey ?? "••••"}). Enter a key below to override it locally.`
  }

  return "Required for portraits, character sheets, 3D previz, bursts, and video renders. Saved locally on this server."
}

function validateDraftKey(rawValue: string): string | null {
  const trimmed = rawValue.trim()
  if (!trimmed) return "Enter your fal.ai API key."
  if (trimmed.length > FAL_API_KEY_MAX_LENGTH) {
    return "fal.ai API key is too long."
  }
  if (INVALID_KEY_CHARS.test(trimmed)) {
    return "fal.ai API key cannot contain spaces or line breaks."
  }
  return null
}

/**
 * Top-bar HUD trigger and popover for entering, updating, or clearing the
 * server-side fal.ai API key directly from the studio UI.
 */
export const FalApiKeyControl = memo(function FalApiKeyControl() {
  const queryClient = useQueryClient()
  const { data: status } = useQuery(falKeyQueryOptions())

  const [isOpen, setIsOpen] = useAtom(falKeyPopoverOpenAtom)
  const [draftKey, setDraftKey] = useState("")
  const [isRevealed, setIsRevealed] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const helperId = useId()
  const errorId = useId()
  const toggleWarningId = useId()

  const saveMutation = useMutation({
    mutationFn: (apiKey: string) => saveFalApiKey(apiKey),
    onError: (error: Error) => {
      setFeedbackMessage(null)
      setErrorMessage(error.message || "Failed to save fal.ai API key.")
      inputRef.current?.focus()
    },
    onSuccess: (nextStatus) => {
      queryClient.setQueryData(castingQueryKeys.falKey, nextStatus)
      setDraftKey("")
      setIsRevealed(false)
      setErrorMessage(null)
      setFeedbackMessage("fal API key saved locally.")
    },
  })

  const removeMutation = useMutation({
    mutationFn: () => clearFalApiKey(),
    onError: (error: Error) => {
      setFeedbackMessage(null)
      setErrorMessage(error.message || "Failed to remove fal.ai API key.")
    },
    onSuccess: (nextStatus) => {
      queryClient.setQueryData(castingQueryKeys.falKey, nextStatus)
      setDraftKey("")
      setIsRevealed(false)
      setErrorMessage(null)
      setFeedbackMessage(
        nextStatus.hasEnvKey
          ? "Local override removed. Using FAL_API_KEY from env."
          : "Saved fal API key removed."
      )
    },
  })

  const isBusy = saveMutation.isPending || removeMutation.isPending
  const isUnavailable = status !== undefined && !status.available
  const tooltip = formatFalTooltip(status)
  const badgeLabel = formatFalBadgeLabel(status)
  const description = formatFalDescription(status)
  const fieldLabel =
    status?.source === "ui"
      ? "Replace key"
      : status?.source === "env"
        ? "Override key"
        : "API key"

  const describedBy = [helperId, errorMessage ? errorId : null]
    .filter(Boolean)
    .join(" ")

  function handleOpenChange(nextOpen: boolean) {
    setIsOpen(nextOpen)
    if (!nextOpen) {
      setDraftKey("")
      setIsRevealed(false)
      setErrorMessage(null)
      setFeedbackMessage(null)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isBusy) return

    const validationError = validateDraftKey(draftKey)
    if (validationError) {
      setFeedbackMessage(null)
      setErrorMessage(validationError)
      inputRef.current?.focus()
      return
    }

    setErrorMessage(null)
    setFeedbackMessage(null)
    saveMutation.mutate(draftKey.trim())
  }

  function handleRemove() {
    if (isBusy) return
    setErrorMessage(null)
    setFeedbackMessage(null)
    removeMutation.mutate()
  }

  return (
    <div className="relative flex items-center">
      <Popover onOpenChange={handleOpenChange} open={isOpen}>
        <PopoverTrigger
          render={
            <Button
              aria-label="fal API key settings"
              className={cn(
                "px-2.5",
                !isOpen && status?.available && "text-hud-foreground/85"
              )}
              size="sm"
              title={tooltip}
              variant={isOpen ? "hud-active" : "hud"}
            />
          }
        >
          <FalLogo />
          <span className="hidden @min-[540px]:inline">fal API</span>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          className="w-80 space-y-3"
          initialFocus={inputRef}
          side="bottom"
          sideOffset={10}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <FalLogo />
              <PopoverTitle className="truncate">fal API key</PopoverTitle>
              <Badge variant="quiet">{badgeLabel}</Badge>
            </div>

            <PopoverClose
              render={
                <Button
                  aria-label="Close fal API key settings"
                  size="icon-xs"
                  variant="secondary"
                />
              }
            >
              <CloseIcon aria-hidden="true" />
            </PopoverClose>
          </div>

          <PopoverDescription id={helperId}>{description}</PopoverDescription>

          <form className="space-y-2.5" noValidate onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label
                className="block text-xs font-medium text-foreground"
                htmlFor={inputId}
              >
                {fieldLabel}
              </label>

              <div className="relative">
                <Input
                  aria-describedby={describedBy}
                  aria-invalid={errorMessage ? true : undefined}
                  autoCapitalize="none"
                  autoComplete="off"
                  autoCorrect="off"
                  className="pr-9 font-mono"
                  disabled={isBusy}
                  enterKeyHint="done"
                  id={inputId}
                  name="falApiKey"
                  onChange={(event) => {
                    setDraftKey(event.target.value)
                    if (errorMessage) setErrorMessage(null)
                    if (feedbackMessage) setFeedbackMessage(null)
                  }}
                  placeholder={status?.maskedKey ?? "key_id:key_secret"}
                  ref={inputRef}
                  spellCheck={false}
                  type={isRevealed ? "text" : "password"}
                  value={draftKey}
                />

                <Button
                  aria-describedby={toggleWarningId}
                  aria-label={isRevealed ? "Hide API key" : "Show API key"}
                  aria-pressed={isRevealed}
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                  disabled={isBusy}
                  onClick={() => setIsRevealed((previous) => !previous)}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                >
                  {isRevealed ? (
                    <HideIcon aria-hidden="true" />
                  ) : (
                    <ShowIcon aria-hidden="true" />
                  )}
                </Button>
                <span className="sr-only" id={toggleWarningId}>
                  Warning: showing the key displays it on your screen.
                </span>
              </div>
            </div>

            {errorMessage && (
              <p
                aria-live="polite"
                className="text-xs leading-5 text-destructive"
                id={errorId}
                role="alert"
              >
                {errorMessage}
              </p>
            )}

            {feedbackMessage && (
              <p
                aria-live="polite"
                className="text-xs leading-5 text-muted-foreground"
                role="status"
              >
                {feedbackMessage}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              {status?.hasUiKey ? (
                <Button
                  disabled={isBusy}
                  onClick={handleRemove}
                  size="sm"
                  type="button"
                  variant="destructive"
                >
                  {removeMutation.isPending
                    ? "Removing…"
                    : status.hasEnvKey
                      ? "Reset to env"
                      : "Remove"}
                </Button>
              ) : (
                <a
                  className="inline-flex items-center gap-1 rounded-full px-1 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-ring"
                  href={FAL_KEYS_URL}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <span>Get a key</span>
                  <ProceedIcon aria-hidden="true" className="size-3" />
                </a>
              )}

              <Button disabled={isBusy} size="sm" type="submit">
                {saveMutation.isPending
                  ? "Saving…"
                  : status?.hasUiKey
                    ? "Update key"
                    : "Save key"}
              </Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>

      {isUnavailable && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 size-1.5 rounded-full bg-destructive"
            title="FAL_API_KEY is not configured"
          />
          <span className="sr-only">(FAL_API_KEY is not configured)</span>
        </>
      )}
    </div>
  )
})
