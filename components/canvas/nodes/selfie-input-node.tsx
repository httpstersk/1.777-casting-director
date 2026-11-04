"use client"

import { ArrowsOutSimple, Sparkle, UploadSimple } from "@phosphor-icons/react"
import { useAtom, useAtomValue } from "jotai"
import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  memo,
  useRef,
} from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Input } from "@/components/ui/input"
import {
  castingRunAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
} from "@/lib/atoms"

/**
 * Step 01 · Reference node inside `group-reference`.
 * Houses the 3:4 portrait dropzone, optional creative steering note input,
 * and the "Cast 10 Variants" submit button directly on the canvas.
 */
export const SelfieInputNode = memo(function SelfieInputNode() {
  const { handleSelfieUpload, openLightbox, runCastingDirector } =
    useCanvasActions()

  const selfieImage = useAtomValue(selfieImageAtom)
  const selfieFileName = useAtomValue(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const castingRun = useAtomValue(castingRunAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const isLoading =
    castingRun?.status === "directing" || castingRun?.status === "generating"
  const error =
    castingRun?.status === "error" ? (castingRun.error ?? null) : null

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) {
      await handleSelfieUpload(file)
    }
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (isLoading) return
    const file = event.dataTransfer.files?.[0]
    if (file && file.type.startsWith("image/")) {
      await handleSelfieUpload(file)
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runCastingDirector()
  }

  return (
    <form
      className="nodrag nopan flex h-full w-full flex-col justify-between gap-3"
      onSubmit={handleSubmit}
    >
      {/* 3:4 Portrait Dropzone */}
      <div
        className="group relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-border bg-background transition-colors"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <input
          accept="image/jpeg,image/png,image/webp"
          aria-label="Upload reference selfie photo"
          className="sr-only"
          disabled={isLoading}
          onChange={handleFileChange}
          ref={fileInputRef}
          type="file"
        />

        {selfieImage ? (
          <>
            <ProgressiveImage
              alt="Uploaded reference portrait"
              height={800}
              sizes="312px"
              src={selfieImage}
              width={600}
            />
            <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1.5 rounded-md border border-border/80 bg-background/90 px-2.5 py-1.5 text-[11px] backdrop-blur-xs">
              <span className="truncate font-mono text-muted-foreground">
                {selfieFileName ?? "Reference portrait"}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  aria-label="Inspect reference portrait"
                  className="inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  onClick={() =>
                    openLightbox({
                      aspectRatio: "3:4",
                      caption: "Reference Portrait · Image 1",
                      src: selfieImage,
                      title: selfieFileName ?? "Reference Portrait",
                    })
                  }
                  type="button"
                >
                  <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
                </button>
                <button
                  className="font-medium text-foreground transition-colors hover:text-muted-foreground disabled:opacity-50"
                  disabled={isLoading}
                  onClick={() => fileInputRef.current?.click()}
                  type="button"
                >
                  Replace
                </button>
              </div>
            </div>
          </>
        ) : (
          <button
            className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center transition-colors hover:bg-secondary/40"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            type="button"
          >
            <div className="flex size-10 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
              <UploadSimple aria-hidden="true" className="size-4" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-foreground">
                Drop portrait or click to browse
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                JPEG, PNG, or WebP · 3:4
              </p>
            </div>
          </button>
        )}
      </div>

      {/* Creative Steering Input + Submit Button */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <label
            className="block font-mono text-[10px] tracking-tight text-muted-foreground uppercase"
            htmlFor="canvas-steering-notes"
          >
            World / Era Steering (Optional)
          </label>
          <Input
            className="nowheel h-8 bg-background text-xs"
            disabled={isLoading}
            id="canvas-steering-notes"
            maxLength={300}
            onChange={(event) => setSteeringNotes(event.target.value)}
            placeholder="e.g. 1970s maritime thriller, 35mm Kodak…"
            value={steeringNotes}
          />
        </div>

        {error && (
          <p
            className="line-clamp-2 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 font-mono text-[11px] text-destructive"
            role="alert"
          >
            {error}
          </p>
        )}

        <button
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-foreground px-3 text-xs font-medium text-background transition-transform hover:bg-foreground/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          disabled={!selfieImage || isLoading}
          type="submit"
        >
          {isLoading ? (
            <>
              <progress
                aria-label="Casting in progress"
                className="loading-spinner"
              />
              <span>Casting 10 Variants…</span>
            </>
          ) : (
            <>
              <Sparkle aria-hidden="true" className="size-3.5" weight="fill" />
              <span>
                {castingRun ? "Re-Cast 10 Variants" : "Cast 10 Variants"}
              </span>
            </>
          )}
        </button>
      </div>
    </form>
  )
})
