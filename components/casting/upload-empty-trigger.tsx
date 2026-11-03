"use client"

import { UploadSimple } from "@phosphor-icons/react"

/** Props for {@link UploadEmptyTrigger}. */
export interface UploadEmptyTriggerProps {
  /** Secondary hint line displayed under the title. */
  description: string
  /** Whether the button is disabled during loading. */
  isDisabled: boolean
  /** Primary prompt label inside the empty dropzone. */
  title: string
  /** Callback invoked when the user clicks to open the file picker. */
  onTriggerClick: () => void
}

/**
 * Shared empty-state dropzone trigger button used across image upload stages.
 */
export function UploadEmptyTrigger({
  description,
  isDisabled,
  onTriggerClick,
  title,
}: UploadEmptyTriggerProps) {
  return (
    <button
      className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center transition-colors hover:bg-secondary/40"
      disabled={isDisabled}
      onClick={onTriggerClick}
      type="button"
    >
      <div className="flex size-10 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
        <UploadSimple aria-hidden="true" className="size-4" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="font-mono text-xs text-muted-foreground">{description}</p>
      </div>
    </button>
  )
}
