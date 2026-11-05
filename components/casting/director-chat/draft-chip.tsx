import { CloseIcon } from "@/lib/icons"
import type { DirectorChatAttachment } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Label naming one draft the way the canvas tiles do. */
export function formatDraftLabel({
  takeNumber,
  variationNumber,
}: DirectorChatAttachment): string {
  return `Take ${takeNumber} · V${variationNumber}`
}

/** Props for {@link DraftChip}. */
export interface DraftChipProps {
  attachment: DirectorChatAttachment
  className?: string
  /** Shows a remove button when set. */
  onRemove?: () => void
}

/** Small pill naming a draft attached to a chat message. */
export function DraftChip({ attachment, className, onRemove }: DraftChipProps) {
  const label = formatDraftLabel(attachment)

  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-secondary text-xs font-medium text-foreground tabular-nums",
        onRemove ? "pr-1 pl-2.5" : "px-2.5",
        className
      )}
    >
      {label}
      {onRemove && (
        <button
          aria-label={`Remove ${label}`}
          className="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-ring"
          onClick={onRemove}
          type="button"
        >
          <CloseIcon aria-hidden="true" className="size-3" />
        </button>
      )}
    </span>
  )
}
