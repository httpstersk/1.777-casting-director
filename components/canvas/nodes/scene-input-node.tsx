"use client"

import {
  ArrowsOutSimple,
  ArrowUpRight,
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
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
} from "@/lib/atoms"

/**
 * Step 04 · Scene Setup node inside `group-scene`.
 * Houses the 16:9 Scene Visual Still dropzone, dramatic brief textarea,
 * and the burst shooting action button.
 */
export const SceneInputNode = memo(function SceneInputNode() {
  const { handleSceneStillUpload, openLightbox, runBurstShooting } =
    useCanvasActions()

  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const sceneStillFileName = useAtomValue(sceneStillFileNameAtom)
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const burstRun = useAtomValue(burstRunAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const isLoading =
    burstRun?.status === "waiting" ||
    burstRun?.status === "directing" ||
    burstRun?.status === "generating"
  const error = burstRun?.status === "error" ? (burstRun.error ?? null) : null

  const selectedCount = selectedVariantNumbers.length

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
        className="studio-tile group relative aspect-video w-full overflow-hidden"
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
            <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
              <button
                aria-label="Inspect scene visual still"
                className="studio-flat-bar inline-flex size-8 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
                onClick={() =>
                  openLightbox({
                    aspectRatio: "16:9",
                    src: sceneStillImage,
                    title: sceneStillFileName ?? "Scene Still",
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
                Drop scene still
              </p>
              <p className="text-[11px] text-muted-foreground">
                or click to browse
              </p>
            </div>
          </button>
        )}
      </div>

      {/* Dramatic Brief Textarea */}
      <div className="flex flex-1 flex-col">
        <label className="sr-only" htmlFor="canvas-scene-brief">
          Action, camera movement, or dialogue brief (optional)
        </label>
        <textarea
          className="nowheel flex-1 resize-none rounded-2xl bg-secondary px-3.5 py-3 text-xs leading-relaxed font-medium text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
          disabled={isLoading}
          id="canvas-scene-brief"
          maxLength={1000}
          onChange={(event) => setSceneBrief(event.target.value)}
          placeholder="Action, blocking, or dialogue notes (optional)…"
          value={sceneBrief}
        />
      </div>

      {/* Error + Submit Bar */}
      <div className="space-y-2">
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
          disabled={!sceneStillImage || selectedCount === 0 || isLoading}
          type="submit"
        >
          {isLoading ? (
            <>
              <span className="font-dot tracking-wider uppercase">
                {burstRun?.status === "waiting"
                  ? "Preparing sheets…"
                  : "Shooting…"}
              </span>
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-background">
                <span
                  aria-label="Burst shooting in progress"
                  className="size-2 animate-pulse rounded-full bg-signal"
                />
              </span>
            </>
          ) : (
            <>
              <span>{burstRun ? "Reshoot bursts" : "Shoot bursts"}</span>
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
