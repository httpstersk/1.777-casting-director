"use client"

import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { selectAtom } from "jotai/utils"
import { type FormEvent, memo, useId, useRef } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  burstRunAtom,
  castVariantNumbersAtom,
  enabledBurstIdsAtom,
  sceneBriefAtom,
  sceneStillImageAtom,
  toggleBurstMethodAtom,
} from "@/lib/atoms"
import { ProceedIcon, SceneDigestIcon, SwapIcon, UploadIcon } from "@/lib/icons"
import {
  BURST_DEFINITIONS,
  CAMERA_BURST_DEFINITIONS,
  CAMERA_BURSTS_META_LABEL,
  SCENE_BRIEF_MAX_LENGTH,
  SCENE_DIGEST_BURST_DEFINITION,
  SCENE_DIGEST_BURST_ID,
  SCENE_DIGEST_META_LABEL,
} from "@/lib/pipeline/constants"
import { isRunInFlight } from "@/lib/runs"
import { cn } from "@/lib/utils"

const SCENE_DIGEST_BURST = SCENE_DIGEST_BURST_DEFINITION

const selectBurstInputState = selectAtom(
  burstRunAtom,
  (run) => ({
    error: run?.status === "error" ? (run.error ?? null) : null,
    hasRun: Boolean(run),
    isLoading: isRunInFlight(run),
    isWaiting: run?.status === "waiting",
  }),
  (a, b) =>
    a.error === b.error &&
    a.hasRun === b.hasRun &&
    a.isLoading === b.isLoading &&
    a.isWaiting === b.isWaiting
)

/**
 * Step 04 · Scene Setup node inside `group-scene`.
 * Houses the 16:9 Scene Visual Still dropzone, dramatic brief textarea,
 * burst method switches, and the burst shooting action button.
 */
export const SceneInputNode = memo(function SceneInputNode() {
  const { handleSceneStillUpload, runBurstShooting } = useCanvasActions()

  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const castVariantNumbers = useAtomValue(castVariantNumbersAtom)
  const { error, hasRun, isLoading, isWaiting } = useAtomValue(
    selectBurstInputState
  )
  const enabledBurstIds = useAtomValue(enabledBurstIdsAtom)
  const toggleBurstMethod = useSetAtom(toggleBurstMethodAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const methodsLabelId = useId()

  const castCount = castVariantNumbers.length
  const enabledCount = enabledBurstIds.length
  const enabledCameraCount = enabledBurstIds.filter(
    (id) => id !== SCENE_DIGEST_BURST_ID
  ).length
  const isSceneDigestEnabled = enabledBurstIds.includes(SCENE_DIGEST_BURST_ID)
  const submitLabel =
    enabledCount === 0
      ? "Select a burst method"
      : `${hasRun ? "Reshoot" : "Shoot"} ${enabledCount} ${enabledCount === 1 ? "burst" : "bursts"}`

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runBurstShooting()
  }

  return (
    <InputNode.Root onSubmit={handleSubmit}>
      <InputNode.Dropzone
        accept="image/jpeg,image/png,image/webp"
        ariaLabel="Upload 16:9 scene visual still"
        className="aspect-video shrink-0"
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

      {/* Dramatic Brief / Storyline Textarea */}
      <div className="flex min-h-0 flex-1 flex-col">
        <label className="sr-only" htmlFor="canvas-scene-brief">
          {isSceneDigestEnabled
            ? "Entire scene or storyline: every location, threshold, vehicle, prop, and key story beat"
            : "Action, wardrobe or look changes, blocking, or other brief (optional)"}
        </label>
        <Textarea
          className="nowheel min-h-0 flex-1"
          disabled={isLoading}
          id="canvas-scene-brief"
          maxLength={SCENE_BRIEF_MAX_LENGTH}
          onChange={(event) => setSceneBrief(event.target.value)}
          placeholder={
            isSceneDigestEnabled
              ? "Describe the entire scene or storyline: every location, threshold, vehicle, prop, and key story beat…"
              : "Action, wardrobe/look changes, blocking, or other notes (optional)…"
          }
          value={sceneBrief}
        />
      </div>

      {/* Burst Method Selection Switches (A–F 5s grammars + G 30s Scene Digest) */}
      <div
        aria-labelledby={methodsLabelId}
        className="studio-tile shrink-0 space-y-1.5 p-2"
        role="group"
      >
        <div className="flex items-center justify-between px-1.5">
          <span
            className="text-xs font-medium text-muted-foreground"
            id={methodsLabelId}
          >
            Camera bursts · {CAMERA_BURSTS_META_LABEL}
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {enabledCameraCount}/{CAMERA_BURST_DEFINITIONS.length}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-1.5">
          {CAMERA_BURST_DEFINITIONS.map((def) => {
            const isEnabled = enabledBurstIds.includes(def.burstId)
            return (
              <label
                className={cn(
                  "flex h-7 min-w-0 items-center justify-between gap-2 text-xs",
                  !isLoading && "cursor-pointer"
                )}
                key={def.burstId}
                title={`${def.title} — ${def.subtitle}`}
              >
                <span
                  className={cn(
                    "truncate font-medium transition-colors",
                    isEnabled ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  {def.title}
                </span>
                <Switch
                  aria-label={`Include ${def.title} burst method`}
                  checked={isEnabled}
                  disabled={isLoading}
                  onCheckedChange={(checked) =>
                    toggleBurstMethod({ burstId: def.burstId, checked })
                  }
                />
              </label>
            )
          })}
        </div>

        {SCENE_DIGEST_BURST && (
          <div className="pt-0.5">
            <label
              className={cn(
                "flex h-9 min-w-0 items-center justify-between gap-2 rounded-field px-2.5 text-xs transition-colors",
                isSceneDigestEnabled ? "bg-raised" : "bg-card",
                !isLoading && "cursor-pointer"
              )}
              title={`${SCENE_DIGEST_BURST.title} — ${SCENE_DIGEST_BURST.subtitle}`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <SceneDigestIcon
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0 transition-colors",
                    isSceneDigestEnabled
                      ? "text-foreground"
                      : "text-muted-foreground"
                  )}
                />
                <span
                  className={cn(
                    "truncate font-medium transition-colors",
                    isSceneDigestEnabled
                      ? "text-foreground"
                      : "text-muted-foreground"
                  )}
                >
                  {SCENE_DIGEST_BURST.title}
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                  {SCENE_DIGEST_META_LABEL}
                </span>
              </span>
              <Switch
                aria-label={`Include ${SCENE_DIGEST_BURST.title} burst method`}
                checked={isSceneDigestEnabled}
                disabled={isLoading}
                onCheckedChange={(checked) =>
                  toggleBurstMethod({
                    burstId: SCENE_DIGEST_BURST.burstId,
                    checked,
                  })
                }
              />
            </label>
          </div>
        )}
      </div>

      {/* Error + Submit Bar */}
      <div className="shrink-0 space-y-2.5">
        {error && <InputNode.Error>{error}</InputNode.Error>}

        <StepAction
          disabled={
            !sceneStillImage || castCount === 0 || enabledCount === 0 || isLoading
          }
          icon={<ProceedIcon aria-hidden="true" />}
          isLoading={isLoading}
          loadingLabel={isWaiting ? "Preparing sheets…" : "Shooting…"}
          type="submit"
        >
          {submitLabel}
        </StepAction>
      </div>
    </InputNode.Root>
  )
})
