"use client"

import { useAtomValue, useSetAtom } from "jotai"
import { useState } from "react"

import { ElapsedTimer } from "@/components/canvas/media/generating-placeholder"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { directorTakesAtom, requestCanvasFocusAtom } from "@/lib/atoms"
import { isProposalTakeGone } from "@/lib/director/proposal-machine"
import { ExpandIcon } from "@/lib/icons"
import type {
  DirectorRevisionProposal,
  DirectorRevisionVideo,
  DirectorVariationNumber,
  DirectorVideoResultItem,
} from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Props for {@link ProposalCard}. */
export interface ProposalCardProps {
  /** True while the reply carrying this proposal is still streaming; it cannot render yet. */
  isLive?: boolean
  messageId: string
  onDismiss: (messageId: string) => void
  onRender: (
    messageId: string,
    editedVideos?: readonly DirectorRevisionVideo[]
  ) => void
  proposal: DirectorRevisionProposal
}

/** Live status of one rendered draft inside the card header row. */
function DraftStatus({
  video,
}: {
  video: DirectorVideoResultItem | undefined
}) {
  if (!video) return null
  if (video.status === "generating") {
    return (
      <span className="inline-flex items-center gap-1.5 text-foreground">
        <Spinner label="Rendering" size="xs" />
        <ElapsedTimer startedAt={video.startedAt} />
      </span>
    )
  }
  if (video.status === "error") {
    return <span className="text-destructive">Failed</span>
  }
  return <span className="text-muted-foreground">Ready</span>
}

/**
 * A revision the director proposed: what changes in each draft, with the
 * prompt open for edits, and nothing rendered until the user presses Render.
 * Once rendered it follows the new take and pans the canvas to it on click.
 */
export function ProposalCard({
  isLive = false,
  messageId,
  onDismiss,
  onRender,
  proposal,
}: ProposalCardProps) {
  const takes = useAtomValue(directorTakesAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)
  const [editedPrompts, setEditedPrompts] = useState<
    Partial<Record<DirectorVariationNumber, string>>
  >({})
  const [openPrompt, setOpenPrompt] = useState<DirectorVariationNumber | null>(
    null
  )

  const takeRow = proposal.takeId
    ? takes.findIndex((take) => take.id === proposal.takeId)
    : -1
  const take = takeRow >= 0 ? takes[takeRow] : undefined
  const takeNumber =
    take?.takeNumber ?? Math.max(1, ...takes.map((item) => item.takeNumber)) + 1
  const isPending = proposal.state === "pending"
  const isGone = isProposalTakeGone(proposal, Boolean(take))

  function focusTake() {
    if (takeRow < 0) return
    requestCanvasFocus({
      directorTakeRow: takeRow,
      reason: "user",
      stepId: "director",
    })
  }

  function render() {
    const videos = proposal.videos.map((video) => {
      const edited = editedPrompts[video.variationNumber]?.trim()
      return edited && edited !== video.prompt
        ? { ...video, prompt: edited }
        : video
    })
    const hasEdits = videos.some(
      (video, index) => video !== proposal.videos[index]
    )
    onRender(messageId, hasEdits ? videos : undefined)
  }

  const stateLabel =
    proposal.state === "dismissed"
      ? "Dismissed"
      : proposal.state === "rendering"
        ? "Rendering"
        : proposal.state === "rendered"
          ? "Rendered"
          : "Proposed"

  return (
    <section
      aria-label={`Proposed revision, take ${takeNumber}`}
      className={cn(
        "flex flex-col gap-2.5 rounded-field bg-raised p-3",
        proposal.state === "dismissed" && "opacity-60"
      )}
    >
      <header className="flex items-baseline justify-between gap-3">
        <h3 className="font-medium text-foreground tabular-nums">
          {isGone ? "Earlier take" : `Take ${takeNumber}`}
        </h3>
        <span
          className={cn(
            proposal.state === "rendering"
              ? "text-shimmer text-foreground"
              : "text-muted-foreground"
          )}
        >
          {stateLabel}
        </span>
      </header>

      {proposal.summary && (
        <p className="leading-relaxed text-pretty text-muted-foreground">
          {proposal.summary}
        </p>
      )}

      {proposal.state !== "dismissed" && (
        <ul className="flex flex-col gap-1.5">
          {proposal.videos.map((video) => {
            const rendered = take?.videos.find(
              (item) => item.variationNumber === video.variationNumber
            )
            const videoUrl = rendered?.upscaledVideoUrl ?? rendered?.videoUrl
            const isPromptOpen = openPrompt === video.variationNumber
            const promptId = `proposal-${messageId}-prompt-${video.variationNumber}`

            const isGeneratingDraft = rendered?.status === "generating"

            return (
              <li
                className={cn(
                  "flex flex-col gap-1.5 rounded-field bg-secondary p-2.5",
                  isGeneratingDraft && "generating-border"
                )}
                key={video.variationNumber}
                style={
                  isGeneratingDraft
                    ? {
                        "--shimmer-delay": `${(video.variationNumber - 1) * -360}ms`,
                      }
                    : undefined
                }
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate font-medium text-foreground">
                    V{video.variationNumber}
                    {video.styleLabel && (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {video.styleLabel}
                      </span>
                    )}
                  </span>
                  <DraftStatus video={rendered} />
                </div>

                {video.changeNote && (
                  <p className="leading-relaxed text-pretty text-foreground">
                    {video.changeNote}
                  </p>
                )}

                {isGeneratingDraft && (
                  <div
                    aria-hidden="true"
                    className="dot-matrix-grid relative aspect-video w-full overflow-hidden rounded-field bg-card"
                  >
                    <div className="canvas-shimmer-sweep" />
                  </div>
                )}

                {rendered?.status === "ready" && videoUrl && (
                  <button
                    aria-label={`Show take ${takeNumber}, V${video.variationNumber} on the canvas`}
                    className="overflow-hidden rounded-field focus-ring"
                    onClick={focusTake}
                    type="button"
                  >
                    <video
                      className="aspect-video w-full bg-foreground/5 object-cover"
                      muted
                      playsInline
                      preload="metadata"
                      src={`${videoUrl}#t=0.5`}
                    />
                  </button>
                )}

                {rendered?.status === "error" && rendered.error && (
                  <p className="line-clamp-3 text-destructive">
                    {rendered.error}
                  </p>
                )}

                {isPending && (
                  <>
                    <Button
                      aria-controls={promptId}
                      aria-expanded={isPromptOpen}
                      className="self-start"
                      onClick={() =>
                        setOpenPrompt(
                          isPromptOpen ? null : video.variationNumber
                        )
                      }
                      size="xs"
                      variant="ghost"
                    >
                      {editedPrompts[video.variationNumber] !== undefined &&
                      editedPrompts[video.variationNumber] !== video.prompt
                        ? "Prompt (edited)"
                        : "Prompt"}
                      <ExpandIcon
                        aria-hidden="true"
                        className={cn(
                          "transition-transform duration-150",
                          isPromptOpen && "rotate-180"
                        )}
                      />
                    </Button>
                    {isPromptOpen && (
                      <Textarea
                        aria-label={`Prompt for V${video.variationNumber}`}
                        className="field-sizing-content max-h-72 min-h-24"
                        id={promptId}
                        onChange={(event) =>
                          setEditedPrompts((prev) => ({
                            ...prev,
                            [video.variationNumber]: event.target.value,
                          }))
                        }
                        value={
                          editedPrompts[video.variationNumber] ?? video.prompt
                        }
                      />
                    )}
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {isPending && (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            disabled={isLive}
            onClick={() => onDismiss(messageId)}
            size="sm"
            variant="ghost"
          >
            Dismiss
          </Button>
          <Button disabled={isLive} onClick={render} size="sm">
            Render take {takeNumber}
          </Button>
        </div>
      )}

      {take && (
        <Button
          className="self-start"
          onClick={focusTake}
          size="xs"
          variant="ghost"
        >
          Show on canvas
        </Button>
      )}

      {isGone && (
        <p className="text-muted-foreground">
          A new director run cleared this take from the canvas.
        </p>
      )}
    </section>
  )
}
