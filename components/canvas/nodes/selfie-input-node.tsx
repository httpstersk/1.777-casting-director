"use client"

import {
  ArrowsOutSimple,
  ArrowUpRight,
  FastForward,
  UploadSimple,
} from "@phosphor-icons/react"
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
import { Switch } from "@/components/ui/switch"
import {
  castingRunAtom,
  directCastModeAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
} from "@/lib/atoms"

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
    if (isDirectCastMode) {
      runDirectCast()
      return
    }
    await runCastingDirector()
  }

  return (
    <form
      className="nodrag nopan flex h-full w-full flex-col justify-between gap-3"
      onSubmit={handleSubmit}
    >
      {/* 3:4 Portrait Dropzone */}
      <div
        className="studio-tile group relative aspect-[3/4] w-full overflow-hidden"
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
            <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
              <button
                aria-label="Inspect reference portrait"
                className="studio-flat-bar inline-flex size-8 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
                onClick={() =>
                  openLightbox({
                    aspectRatio: "3:4",
                    src: selfieImage,
                    title: selfieFileName ?? "Reference Portrait",
                  })
                }
                type="button"
              >
                <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
              </button>
              <button
                className="inline-flex h-8 items-center rounded-full bg-foreground px-3.5 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.96] disabled:opacity-50"
                disabled={isLoading}
                onClick={() => fileInputRef.current?.click()}
                type="button"
              >
                Replace
              </button>
            </div>
          </>
        ) : (
          <button
            className="flex h-full w-full flex-col items-center justify-center gap-3.5 bg-secondary p-6 text-center transition-colors hover:bg-accent"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            type="button"
          >
            <div className="flex size-14 items-center justify-center rounded-full bg-foreground text-background">
              <UploadSimple
                aria-hidden="true"
                className="size-5"
                weight="bold"
              />
            </div>
            <div className="space-y-0.5">
              <p className="text-sm font-bold tracking-[-0.02em] text-foreground">
                Drop reference portrait
              </p>
              <p className="text-[11px] text-muted-foreground">
                or click to browse
              </p>
            </div>
          </button>
        )}
      </div>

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

        {isDirectCastMode ? (
          <p className="flex h-10 items-center rounded-2xl bg-secondary px-3.5 text-[11px] leading-relaxed text-muted-foreground">
            Character sheet generates directly from your photo — no cast.
          </p>
        ) : (
          <div>
            <label className="sr-only" htmlFor="canvas-steering-notes">
              Style or era direction (optional)
            </label>
            <input
              className="nowheel h-10 w-full rounded-2xl bg-secondary px-3.5 text-xs font-medium text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
              disabled={isLoading}
              id="canvas-steering-notes"
              maxLength={300}
              onChange={(event) => setSteeringNotes(event.target.value)}
              placeholder="Style or era notes (optional)…"
              type="text"
              value={steeringNotes}
            />
          </div>
        )}

        {error && (
          <p
            className="line-clamp-2 rounded-2xl border border-destructive/40 bg-secondary px-3 py-2 text-[11px] font-medium text-destructive"
            role="alert"
          >
            {error}
          </p>
        )}

        <button
          className="inline-flex h-10 w-full items-center justify-between rounded-full bg-foreground pr-1.5 pl-4 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
          disabled={!selfieImage || isLoading}
          type="submit"
        >
          {isLoading ? (
            <>
              <span className="font-dot tracking-wider uppercase">
                Casting…
              </span>
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-background">
                <span
                  aria-label="Casting in progress"
                  className="size-2 animate-pulse rounded-full bg-signal"
                />
              </span>
            </>
          ) : isDirectCastMode ? (
            <>
              <span>
                {hasDirectCastRun ? "Regenerate sheet" : "Generate sheet"}
              </span>
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-background text-foreground">
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5"
                  weight="bold"
                />
              </span>
            </>
          ) : (
            <>
              <span>{castingRun ? "Recast" : "Generate cast"}</span>
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-background text-foreground">
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5"
                  weight="bold"
                />
              </span>
            </>
          )}
        </button>
      </div>
    </form>
  )
})
