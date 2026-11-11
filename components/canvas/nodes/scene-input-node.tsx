"use client"

import { useAtom, useAtomValue } from "jotai"
import { type FormEvent, memo, useRef } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Textarea } from "@/components/ui/textarea"
import {
  burstRunAtom,
  castVariantNumbersAtom,
  sceneBriefAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import { ProceedIcon, SwapIcon, UploadIcon } from "@/lib/icons"
import { isRunInFlight } from "@/lib/runs"

/**
 * Step 04 · Scene Setup node inside `group-scene`.
 * Houses the 16:9 Scene Visual Still dropzone, dramatic brief textarea,
 * and the burst shooting action button.
 */
export const SceneInputNode = memo(function SceneInputNode() {
  const { handleSceneStillUpload, runBurstShooting } = useCanvasActions()

  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const castVariantNumbers = useAtomValue(castVariantNumbersAtom)
  const burstRun = useAtomValue(burstRunAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const isLoading = isRunInFlight(burstRun)
  const error = burstRun?.status === "error" ? (burstRun.error ?? null) : null

  const castCount = castVariantNumbers.length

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
              <StepAction
                disabled={isLoading}
                icon={<SwapIcon aria-hidden="true" />}
                onClick={() => fileInputRef.current?.click()}
                size="compact"
                variant="raised"
              >
                Replace
              </StepAction>
            </InputNode.MediaActions>
          </>
        ) : (
          <InputNode.DropzoneEmpty
            disabled={isLoading}
            icon={<UploadIcon aria-hidden="true" className="size-5" />}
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
        <Textarea
          className="nowheel flex-1"
          disabled={isLoading}
          id="canvas-scene-brief"
          maxLength={1000}
          onChange={(event) => setSceneBrief(event.target.value)}
          placeholder="Action, blocking, or other notes (optional)…"
          value={sceneBrief}
        />
      </div>

      {/* Error + Submit Bar */}
      <div className="space-y-2.5">
        {error && <InputNode.Error>{error}</InputNode.Error>}

        <StepAction
          disabled={!sceneStillImage || castCount === 0 || isLoading}
          icon={<ProceedIcon aria-hidden="true" />}
          isLoading={isLoading}
          loadingLabel={
            burstRun?.status === "waiting" ? "Preparing sheets…" : "Shooting…"
          }
          type="submit"
        >
          {burstRun ? "Reshoot bursts" : "Shoot bursts"}
        </StepAction>
      </div>
    </InputNode.Root>
  )
})
