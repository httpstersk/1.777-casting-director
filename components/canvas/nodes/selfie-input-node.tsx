"use client"

import { ArrowUpRight, FastForward, UploadSimple } from "@phosphor-icons/react"
import { useAtom, useAtomValue } from "jotai"
import { type FormEvent, memo, useRef } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Switch } from "@/components/ui/switch"
import {
  castingRunAtom,
  directCastModeAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
} from "@/lib/atoms"
import type { CastingRun } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Props for {@link SelfieSubmitContent}. */
interface SelfieSubmitContentProps {
  castingRun: CastingRun | null
  hasDirectCastRun: boolean
  isDirectCastMode: boolean
  isLoading: boolean
}

/** Resolves the submit button's label + icon for the three possible run states. */
function SelfieSubmitContent({
  castingRun,
  hasDirectCastRun,
  isDirectCastMode,
  isLoading,
}: SelfieSubmitContentProps) {
  if (isLoading) {
    return (
      <>
        <span className="font-dot tracking-wider uppercase">Casting…</span>
        <InputNode.SubmitIconBubble tone="pulse">
          <span
            aria-label="Casting in progress"
            className="size-2 animate-pulse rounded-full bg-signal"
          />
        </InputNode.SubmitIconBubble>
      </>
    )
  }

  if (isDirectCastMode) {
    return (
      <>
        <span>{hasDirectCastRun ? "Regenerate sheet" : "Generate sheet"}</span>
        <InputNode.SubmitIconBubble>
          <ArrowUpRight aria-hidden="true" className="size-3.5" weight="bold" />
        </InputNode.SubmitIconBubble>
      </>
    )
  }

  return (
    <>
      <span>{castingRun ? "Recast" : "Generate cast"}</span>
      <InputNode.SubmitIconBubble>
        <ArrowUpRight aria-hidden="true" className="size-3.5" weight="bold" />
      </InputNode.SubmitIconBubble>
    </>
  )
}

/**
 * Step 01 · Reference node inside `group-reference`.
 * Houses the 3:4 portrait dropzone, a "Skip casting" switch that lets the
 * character sheet generate directly from the photo, and the morphing
 * cast/sheet generation action button directly on the canvas.
 */
export const SelfieInputNode = memo(function SelfieInputNode() {
  const {
    handleSelfieUpload,
    openLightbox,
    runCastingDirector,
    runDirectCast,
  } = useCanvasActions()

  const selfieImage = useAtomValue(selfieImageAtom)
  const selfieFileName = useAtomValue(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const [isDirectCastMode, setIsDirectCastMode] = useAtom(directCastModeAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const isLoading =
    castingRun?.status === "directing" || castingRun?.status === "generating"
  const error =
    castingRun?.status === "error" ? (castingRun.error ?? null) : null
  const hasDirectCastRun = castingRun?.isDirectCast === true

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isDirectCastMode) {
      runDirectCast()
      return
    }
    await runCastingDirector()
  }

  return (
    <InputNode.Root onSubmit={handleSubmit}>
      <InputNode.Dropzone
        accept="image/jpeg,image/png,image/webp"
        ariaLabel="Upload reference selfie photo"
        className="aspect-[3/4]"
        disabled={isLoading}
        fileInputRef={fileInputRef}
        onFileSelected={handleSelfieUpload}
      >
        {selfieImage ? (
          <>
            <ProgressiveImage
              alt="Uploaded reference portrait"
              height={800}
              sizes="312px"
              src={selfieImage}
              width={600}
            />
            <InputNode.MediaActions>
              <InputNode.InspectButton
                ariaLabel="Inspect reference portrait"
                onClick={() =>
                  openLightbox({
                    aspectRatio: "3:4",
                    src: selfieImage,
                    title: selfieFileName ?? "Reference Portrait",
                  })
                }
              />
              <InputNode.PillCta
                disabled={isLoading}
                onClick={() => fileInputRef.current?.click()}
              >
                Replace
              </InputNode.PillCta>
            </InputNode.MediaActions>
          </>
        ) : (
          <InputNode.DropzoneEmpty
            disabled={isLoading}
            icon={
              <UploadSimple
                aria-hidden="true"
                className="size-5"
                weight="bold"
              />
            }
            onClick={() => fileInputRef.current?.click()}
            title="Drop reference portrait"
          />
        )}
      </InputNode.Dropzone>

      {/* Skip Casting Switch + Notes/Explainer + Submit Button */}
      <div className="space-y-2.5">
        {/* Skip-casting mode toggle */}
        <div className="flex h-9 items-center justify-between gap-2 rounded-2xl bg-secondary px-3.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <FastForward aria-hidden="true" className="size-3.5" />
            <span>Skip casting</span>
          </span>
          <Switch
            aria-label="Skip casting and generate a character sheet directly from this photo"
            checked={isDirectCastMode}
            disabled={isLoading}
            onCheckedChange={setIsDirectCastMode}
          />
        </div>

        <div>
          <label className="sr-only" htmlFor="canvas-steering-notes">
            Style or era direction (optional)
          </label>
          <input
            className={cn(
              "nowheel h-10 w-full rounded-2xl bg-secondary px-3.5 text-xs font-medium text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50",
              isDirectCastMode && "line-through placeholder:line-through"
            )}
            disabled={isLoading || isDirectCastMode}
            id="canvas-steering-notes"
            maxLength={300}
            onChange={(event) => setSteeringNotes(event.target.value)}
            placeholder="Style or era notes (optional)…"
            type="text"
            value={steeringNotes}
          />
        </div>

        {error && <InputNode.Error>{error}</InputNode.Error>}

        <InputNode.SubmitButton disabled={!selfieImage || isLoading}>
          <SelfieSubmitContent
            castingRun={castingRun}
            hasDirectCastRun={hasDirectCastRun}
            isDirectCastMode={isDirectCastMode}
            isLoading={isLoading}
          />
        </InputNode.SubmitButton>
      </div>
    </InputNode.Root>
  )
})
