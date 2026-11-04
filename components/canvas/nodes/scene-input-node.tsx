"use client"

import {
  ArrowsOutSimple,
  FilmSlate,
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
import {
  burstRunAtom,
  characterSheetsStateMapAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
} from "@/lib/atoms"

/**
 * Step 04 · Scene Setup node inside `group-scene`.
 * Houses the 16:9 Scene Visual Still (`@Image 1`) dropzone, dramatic brief textarea,
 * live character-sheet readiness indicator, and "Shoot 6 Bursts" button.
 */
export const SceneInputNode = memo(function SceneInputNode() {
  const { handleSceneStillUpload, openLightbox, runBurstShooting } =
    useCanvasActions()

  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const sceneStillFileName = useAtomValue(sceneStillFileNameAtom)
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const sheetsMap = useAtomValue(characterSheetsStateMapAtom)
  const burstRun = useAtomValue(burstRunAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const isLoading =
    burstRun?.status === "waiting" ||
    burstRun?.status === "directing" ||
    burstRun?.status === "generating"
  const error = burstRun?.status === "error" ? (burstRun.error ?? null) : null

  const selectedCount = selectedVariantNumbers.length
  const readySheetsCount = selectedVariantNumbers.filter(
    (num) =>
      sheetsMap[num]?.status === "ready" && Boolean(sheetsMap[num]?.sheetImageUrl)
  ).length

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) {
      await handleSceneStillUpload(file)
    }
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (isLoading) return
    const file = event.dataTransfer.files?.[0]
    if (file && file.type.startsWith("image/")) {
      await handleSceneStillUpload(file)
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runBurstShooting()
  }

  return (
    <form
      className="nodrag nopan flex h-full w-full flex-col justify-between gap-3"
      onSubmit={handleSubmit}
    >
      {/* 16:9 Scene Visual Still Dropzone */}
      <div
        className="group relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-background transition-colors"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <input
          accept="image/jpeg,image/png,image/webp"
          aria-label="Upload 16:9 scene visual still"
          className="sr-only"
          disabled={isLoading}
          onChange={handleFileChange}
          ref={fileInputRef}
          type="file"
        />

        {sceneStillImage ? (
          <>
            <ProgressiveImage
              alt="Uploaded 16:9 scene visual still"
              height={450}
              sizes="400px"
              src={sceneStillImage}
              width={800}
            />
            <div className="pointer-events-none absolute top-2.5 left-2.5">
              <span className="inline-flex h-6 items-center rounded-sm bg-foreground px-1.5 font-mono text-[10px] font-medium text-background">
                @Image 1
              </span>
            </div>
            <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1.5 rounded-md border border-border/80 bg-background/90 px-2.5 py-1.5 text-[11px] backdrop-blur-xs">
              <span className="truncate font-mono text-muted-foreground">
                {sceneStillFileName ?? "Scene visual still"}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  aria-label="Inspect scene visual still"
                  className="inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  onClick={() =>
                    openLightbox({
                      aspectRatio: "16:9",
                      caption: "Scene Visual Still · @Image 1",
                      src: sceneStillImage,
                      title: sceneStillFileName ?? "Scene Visual Still",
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
                Drop 16:9 scene still (@Image 1)
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                JPEG, PNG, or WebP · 16:9
              </p>
            </div>
          </button>
        )}
      </div>

      {/* Dramatic Brief Textarea */}
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label
            className="font-mono text-[10px] tracking-tight text-muted-foreground uppercase"
            htmlFor="canvas-scene-brief"
          >
            Dramatic Beat / Dialogue Brief (Optional)
          </label>
          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
            {selectedCount === 0
              ? "Select cast in 02"
              : `Sheets ${readySheetsCount}/${selectedCount}`}
          </span>
        </div>

        <textarea
          className="nowheel flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none disabled:opacity-50"
          disabled={isLoading}
          id="canvas-scene-brief"
          maxLength={1000}
          onChange={(event) => setSceneBrief(event.target.value)}
          placeholder="Describe the physical action, blocking beat, or spoken line across the 5-second burst window…"
          value={sceneBrief}
        />
      </div>

      {/* Error + Submit Bar */}
      <div className="space-y-2">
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
          disabled={!sceneStillImage || selectedCount === 0 || isLoading}
          type="submit"
        >
          {isLoading ? (
            <>
              <progress
                aria-label="Burst shooting in progress"
                className="loading-spinner"
              />
              <span>
                {burstRun?.status === "waiting"
                  ? "Awaiting Character Sheets…"
                  : "Shooting 6 Bursts…"}
              </span>
            </>
          ) : (
            <>
              <FilmSlate
                aria-hidden="true"
                className="size-3.5"
                weight="fill"
              />
              <span>
                {burstRun ? "Re-Shoot 6 Bursts (5s)" : "Shoot 6 Bursts (5s)"}
              </span>
            </>
          )}
        </button>
      </div>
    </form>
  )
})
