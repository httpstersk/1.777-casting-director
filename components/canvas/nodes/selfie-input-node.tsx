"use client"

import { useAtom, useAtomValue } from "jotai"
import { type FormEvent, memo, useId, useRef } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { WardrobeField } from "@/components/canvas/nodes/wardrobe-field"
import { Input } from "@/components/ui/input"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Switch } from "@/components/ui/switch"
import {
  castingRunAtom,
  castingVividnessAtom,
  directCastModeAtom,
  facialWireframeAtom,
  getWardrobeAnalyzingAtom,
  MAIN_WARDROBE_ANALYSIS_KEY,
  selfieImageAtom,
  steeringNotesAtom,
  wardrobeImagesAtom,
  wardrobeNotesAtom,
} from "@/lib/atoms"
import {
  ProceedIcon,
  SkipIcon,
  SmileyNervousIcon,
  SwapIcon,
  UploadIcon,
  VividnessIcon,
} from "@/lib/icons"
import { CASTING_VIVIDNESS_OPTIONS } from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"
import { isRunInFlight } from "@/lib/runs"

const VIVIDNESS_SEGMENT_OPTIONS = CASTING_VIVIDNESS_OPTIONS.map((option) => ({
  label: option.label,
  title: option.title,
  value: option.id,
}))

/**
 * Step 01 · Reference node inside `group-reference`.
 * Houses the 3:4 portrait dropzone, Skip casting and Wireframe switches,
 * the four-level Vividness segmented control, wardrobe and style notes, and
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
  const [castingVividness, setCastingVividness] = useAtom(castingVividnessAtom)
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
  const vividnessLabelId = useId()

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
        className="min-h-0 flex-1"
        disabled={isLoading}
        fileInputRef={fileInputRef}
        onFileSelected={handleSelfieUpload}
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

      {/* Unified setup tile: options, wardrobe, and style notes */}
      <div className="studio-tile shrink-0 space-y-2 p-2">
        <div className="grid grid-cols-2 gap-2 px-1.5">
          <div className="flex h-7 min-w-0 items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
              <SkipIcon
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted-foreground"
              />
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
            className="flex h-7 min-w-0 items-center justify-between gap-2"
            title="Draw a lime-green facial topology overlay on the Portrait panel. Applies the next time a sheet is generated."
          >
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
              <SmileyNervousIcon
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted-foreground"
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

        <div className="flex items-center justify-between gap-2 pl-1.5">
          <span
            className={cn(
              "inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground transition-opacity",
              isDirectCastMode && "line-through opacity-40"
            )}
            id={vividnessLabelId}
          >
            <VividnessIcon
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground"
            />
            <span className="truncate">Vividness</span>
          </span>
          <SegmentedControl
            aria-labelledby={vividnessLabelId}
            disabled={isLoading || isDirectCastMode}
            onValueChange={setCastingVividness}
            options={VIVIDNESS_SEGMENT_OPTIONS}
            size="sm"
            value={castingVividness}
            variant="raised"
          />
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
      </div>

      {/* Error + Submit Bar */}
      <div className="shrink-0 space-y-2.5">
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
