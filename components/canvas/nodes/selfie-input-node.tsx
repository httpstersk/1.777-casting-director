"use client"

import { useAtom, useAtomValue } from "jotai"
import { type FormEvent, memo, useRef } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { WardrobeField } from "@/components/canvas/nodes/wardrobe-field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import {
  castingRunAtom,
  directCastModeAtom,
  facialWireframeAtom,
  getWardrobeAnalyzingAtom,
  MAIN_WARDROBE_ANALYSIS_KEY,
  selfieImageAtom,
  steeringNotesAtom,
  wardrobeImagesAtom,
  wardrobeNotesAtom,
} from "@/lib/atoms"
import { SELFIE_DROPZONE_HEIGHT } from "@/lib/canvas/layout"
import {
  ProceedIcon,
  SkipIcon,
  SmileyNervousIcon,
  SwapIcon,
  UploadIcon,
} from "@/lib/icons"
import { cn } from "@/lib/utils"
import { isRunInFlight } from "@/lib/runs"

/**
 * Step 01 · Reference node inside `group-reference`.
 * Houses the 3:4 portrait dropzone, Skip casting and Wireframe switches, and
 * the morphing cast/sheet generation action button directly on the canvas.
 */
export const SelfieInputNode = memo(function SelfieInputNode() {
  const {
    addWardrobeImages,
    handleSelfieUpload,
    removeWardrobeImage,
    runCastingDirector,
    runDirectCast,
    setWardrobeNotes,
  } = useCanvasActions()

  const selfieImage = useAtomValue(selfieImageAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const wardrobeImages = useAtomValue(wardrobeImagesAtom)
  const wardrobeNotes = useAtomValue(wardrobeNotesAtom)
  const isAnalyzingWardrobe = useAtomValue(
    getWardrobeAnalyzingAtom(MAIN_WARDROBE_ANALYSIS_KEY)
  )
  const castingRun = useAtomValue(castingRunAtom)
  const [isDirectCastMode, setIsDirectCastMode] = useAtom(directCastModeAtom)
  const [facialWireframe, setFacialWireframe] = useAtom(facialWireframeAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const isLoading = isRunInFlight(castingRun)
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
        className="min-h-0 shrink"
        disabled={isLoading}
        fileInputRef={fileInputRef}
        onFileSelected={handleSelfieUpload}
        // Grid-snapped height; still allowed to shrink if an error banner needs room.
        style={{ flexBasis: SELFIE_DROPZONE_HEIGHT }}
      >
        {selfieImage ? (
          <>
            <ProgressiveImage
              alt="Uploaded reference portrait"
              height={800}
              sizes="400px"
              src={selfieImage}
              width={600}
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
            title="Drop reference portrait"
          />
        )}
      </InputNode.Dropzone>

      {/* Switches, optional wardrobe, steering notes, and submit button */}
      <div className="mt-auto space-y-2.5">
        <div className="flex gap-2">
          <div className="flex h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-full bg-secondary pr-1.5 pl-3.5">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
              <SkipIcon aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">Skip casting</span>
            </span>
            <Switch
              aria-label="Skip casting and generate a character sheet directly from this photo"
              checked={isDirectCastMode}
              disabled={isLoading}
              onCheckedChange={setIsDirectCastMode}
            />
          </div>
          <div
            className="flex h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-full bg-secondary pr-1.5 pl-3.5"
            title="Draw a lime-green facial topology overlay on the Portrait panel. Applies the next time a sheet is generated."
          >
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
              <SmileyNervousIcon
                aria-hidden="true"
                className="size-3.5 shrink-0"
              />
              <span className="truncate">Facial wireframe</span>
            </span>
            <Switch
              aria-label="Facial wireframe"
              checked={facialWireframe}
              onCheckedChange={setFacialWireframe}
            />
          </div>
        </div>

        <WardrobeField
          ariaLabelPrefix="Main character"
          disabled={isLoading}
          images={wardrobeImages}
          isAnalyzing={isAnalyzingWardrobe}
          notes={wardrobeNotes}
          onAddImages={addWardrobeImages}
          onNotesChange={setWardrobeNotes}
          onRemoveImage={removeWardrobeImage}
          placeholder="Wardrobe photo or notes (optional)…"
        />

        <div>
          <label className="sr-only" htmlFor="canvas-steering-notes">
            Style or era direction (optional)
          </label>
          <Input
            className={cn(
              "nowheel",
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

        <StepAction
          disabled={!selfieImage || isLoading}
          icon={<ProceedIcon aria-hidden="true" />}
          isLoading={isLoading}
          loadingLabel="Casting…"
          type="submit"
        >
          {isDirectCastMode
            ? hasDirectCastRun
              ? "Regenerate sheet"
              : "Generate sheet"
            : castingRun
              ? "Recast"
              : "Generate cast"}
        </StepAction>
      </div>
    </InputNode.Root>
  )
})
