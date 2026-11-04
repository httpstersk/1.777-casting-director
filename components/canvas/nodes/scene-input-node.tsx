"use client"

import { ArrowUpRight, UploadSimple } from "@phosphor-icons/react"
import { useAtom, useAtomValue } from "jotai"
import { type FormEvent, memo, useRef } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import {
  burstRunAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
} from "@/lib/atoms"
import type { BurstRun } from "@/lib/pipeline/types"

/** Props for {@link SceneSubmitContent}. */
interface SceneSubmitContentProps {
  burstRun: BurstRun | null
  isLoading: boolean
}

/** Resolves the submit button's label + icon for the loading/idle run states. */
function SceneSubmitContent({ burstRun, isLoading }: SceneSubmitContentProps) {
  if (isLoading) {
    return (
      <>
        <span className="font-dot tracking-wider uppercase">
          {burstRun?.status === "waiting" ? "Preparing sheets…" : "Shooting…"}
        </span>
        <InputNode.SubmitIconBubble tone="pulse">
          <span
            aria-label="Burst shooting in progress"
            className="size-2 animate-pulse rounded-full bg-signal"
          />
        </InputNode.SubmitIconBubble>
      </>
    )
  }

  return (
    <>
      <span>{burstRun ? "Reshoot bursts" : "Shoot bursts"}</span>
      <InputNode.SubmitIconBubble>
        <ArrowUpRight aria-hidden="true" className="size-3.5" weight="bold" />
      </InputNode.SubmitIconBubble>
    </>
  )
}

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runBurstShooting()
  }

  return (
    <InputNode.Root onSubmit={handleSubmit}>
      <InputNode.Dropzone
        accept="image/jpeg,image/png,image/webp"
        ariaLabel="Upload 16:9 scene visual still"
        className="aspect-video"
        disabled={isLoading}
        fileInputRef={fileInputRef}
        onFileSelected={handleSceneStillUpload}
      >
        {sceneStillImage ? (
          <>
            <ProgressiveImage
              alt="Uploaded 16:9 scene visual still"
              height={450}
              sizes="400px"
              src={sceneStillImage}
              width={800}
            />
            <InputNode.MediaActions>
              <InputNode.InspectButton
                ariaLabel="Inspect scene visual still"
                onClick={() =>
                  openLightbox({
                    aspectRatio: "16:9",
                    src: sceneStillImage,
                    title: sceneStillFileName ?? "Scene Still",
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
            title="Drop scene still"
          />
        )}
      </InputNode.Dropzone>

      {/* Dramatic Brief Textarea */}
      <div className="flex flex-1 flex-col">
        <label className="sr-only" htmlFor="canvas-scene-brief">
          Action, camera movement, or other brief (optional)
        </label>
        <textarea
          className="nowheel flex-1 resize-none rounded-2xl bg-secondary px-3.5 py-3 text-xs leading-relaxed font-medium text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
          disabled={isLoading}
          id="canvas-scene-brief"
          maxLength={1000}
          onChange={(event) => setSceneBrief(event.target.value)}
          placeholder="Action, blocking, or other notes (optional)…"
          value={sceneBrief}
        />
      </div>

      {/* Error + Submit Bar */}
      <div className="space-y-2">
        {error && <InputNode.Error>{error}</InputNode.Error>}

        <InputNode.SubmitButton
          disabled={!sceneStillImage || selectedCount === 0 || isLoading}
        >
          <SceneSubmitContent burstRun={burstRun} isLoading={isLoading} />
        </InputNode.SubmitButton>
      </div>
    </InputNode.Root>
  )
})
