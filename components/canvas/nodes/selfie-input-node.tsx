"use client"

import { useAtom, useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import {
  type ChangeEvent,
  type FormEvent,
  memo,
  useId,
  useRef,
  useState,
} from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { WardrobeField } from "@/components/canvas/nodes/wardrobe-field"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { Badge } from "@/components/ui/badge"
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
  selfieImagesAtom,
  steeringNotesAtom,
  wardrobeImagesAtom,
  wardrobeNotesAtom,
} from "@/lib/atoms"
import {
  AddIcon,
  CheckIcon,
  CloseIcon,
  ProceedIcon,
  SkipIcon,
  SmileyNervousIcon,
  SwapIcon,
  UploadIcon,
  VividnessIcon,
} from "@/lib/icons"
import {
  CASTING_VIVIDNESS_OPTIONS,
  MAX_REFERENCE_IMAGES,
} from "@/lib/pipeline/constants"
import { isRunInFlight } from "@/lib/runs"
import { cn } from "@/lib/utils"

const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp"

const selectCastingInputState = selectAtom(
  castingRunAtom,
  (run) => ({
    error: run?.status === "error" ? (run.error ?? null) : null,
    hasDirectCastRun: run?.isDirectCast === true,
    hasRun: Boolean(run),
    isLoading: isRunInFlight(run),
  }),
  (a, b) =>
    a.error === b.error &&
    a.hasDirectCastRun === b.hasDirectCastRun &&
    a.hasRun === b.hasRun &&
    a.isLoading === b.isLoading
)

const VIVIDNESS_SEGMENT_OPTIONS = CASTING_VIVIDNESS_OPTIONS.map((option) => ({
  label: option.label,
  title: option.title,
  value: option.id,
}))

/**
 * Step 01 · Reference node inside `group-reference`.
 * Houses the multi-angle portrait dropzone (1–5 photos of the same person),
 * Skip casting and Wireframe switches, the three-level Vividness segmented
 * control, wardrobe and style notes, and the morphing cast/sheet generation
 * action button directly on the canvas.
 */
export const SelfieInputNode = memo(function SelfieInputNode() {
  const {
    addSelfieImages,
    addWardrobeImages,
    removeSelfieImage,
    removeWardrobeImage,
    replaceSelfieImage,
    runCastingDirector,
    runDirectCast,
    setPrimarySelfieImage,
    setWardrobeNotes,
  } = useCanvasActions()

  const selfieImages = useAtomValue(selfieImagesAtom)
  const [castingVividness, setCastingVividness] = useAtom(castingVividnessAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const wardrobeImages = useAtomValue(wardrobeImagesAtom)
  const wardrobeNotes = useAtomValue(wardrobeNotesAtom)
  const isAnalyzingWardrobe = useAtomValue(
    getWardrobeAnalyzingAtom(MAIN_WARDROBE_ANALYSIS_KEY)
  )
  const { error, hasDirectCastRun, hasRun, isLoading } = useAtomValue(
    selectCastingInputState
  )
  const [isDirectCastMode, setIsDirectCastMode] = useAtom(directCastModeAtom)
  const [facialWireframe, setFacialWireframe] = useAtom(facialWireframeAtom)

  const [selectedIndex, setSelectedIndex] = useState(0)
  const addFileInputRef = useRef<HTMLInputElement | null>(null)
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null)
  const vividnessLabelId = useId()

  const activeIndex = Math.min(
    selectedIndex,
    Math.max(0, selfieImages.length - 1)
  )
  const activeSelfieImage = selfieImages[activeIndex] ?? null
  const remainingAngles = MAX_REFERENCE_IMAGES - selfieImages.length
  const hasMultipleImages = selfieImages.length > 1

  async function handleAddFiles(files: File[]) {
    const validCount = files.filter((file) =>
      file.type.startsWith("image/")
    ).length
    if (validCount === 0 || remainingAngles <= 0) return
    const previousLength = selfieImages.length
    await addSelfieImages(files)
    setSelectedIndex(previousLength === 0 ? 0 : previousLength)
  }

  async function handleReplaceChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (file) {
      await replaceSelfieImage(activeIndex, file)
    }
  }

  function handleRemoveImage(index: number) {
    removeSelfieImage(index)
    if (index < activeIndex) {
      setSelectedIndex(activeIndex - 1)
    } else if (index === activeIndex && activeIndex > 0) {
      setSelectedIndex(activeIndex - 1)
    }
  }

  function handlePromotePrimary() {
    if (activeIndex <= 0) return
    setPrimarySelfieImage(activeIndex)
    setSelectedIndex(0)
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
    <InputNode.Root onSubmit={handleSubmit}>
      <input
        accept={ACCEPTED_IMAGE_TYPES}
        aria-label={`Replace reference portrait ${activeIndex + 1}`}
        className="sr-only"
        disabled={isLoading}
        hidden
        onChange={handleReplaceChange}
        ref={replaceFileInputRef}
        tabIndex={-1}
        type="file"
      />

      <InputNode.Dropzone
        accept={ACCEPTED_IMAGE_TYPES}
        ariaLabel="Upload reference portrait photos of the same person"
        className="min-h-0 flex-1"
        disabled={isLoading}
        fileInputRef={addFileInputRef}
        multiple
        onFilesSelected={handleAddFiles}
      >
        {activeSelfieImage ? (
          <>
            <ProgressiveImage
              alt={
                hasMultipleImages
                  ? `Uploaded reference portrait ${activeIndex + 1} of ${selfieImages.length}`
                  : "Uploaded reference portrait"
              }
              height={800}
              sizes="400px"
              src={activeSelfieImage}
              width={600}
            />

            {hasMultipleImages && (
              <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
                <Badge
                  className="tabular-nums"
                  variant={activeIndex === 0 ? "solid" : "flat"}
                >
                  {activeIndex === 0
                    ? `1/${selfieImages.length} · Primary`
                    : `${activeIndex + 1}/${selfieImages.length}`}
                </Badge>
              </div>
            )}

            {hasMultipleImages && (
              <div
                aria-label="Uploaded reference angles"
                className="absolute bottom-2.5 left-2.5 flex items-center gap-1 rounded-full bg-raised/90 p-1 backdrop-blur-sm"
                role="group"
              >
                {selfieImages.map((imageUrl, index) => {
                  const isActive = index === activeIndex
                  return (
                    <div
                      className="group/thumb relative size-7 shrink-0"
                      key={`${imageUrl.slice(0, 64)}-${imageUrl.length}-${index}`}
                    >
                      <button
                        aria-label={`View reference portrait ${index + 1}${index === 0 ? " (primary)" : ""}`}
                        aria-pressed={isActive}
                        className={cn(
                          "relative block size-full overflow-hidden rounded-full bg-secondary transition-transform duration-150 focus-ring active:scale-95",
                          isActive &&
                            "ring-2 ring-primary ring-offset-1 ring-offset-raised"
                        )}
                        onClick={() => setSelectedIndex(index)}
                        title={
                          index === 0
                            ? "Reference 1 (Primary)"
                            : `Reference ${index + 1}`
                        }
                        type="button"
                      >
                        <ProgressiveImage
                          alt={`Reference angle ${index + 1}`}
                          height={112}
                          sizes="28px"
                          src={imageUrl}
                          width={112}
                        />
                      </button>
                      <button
                        aria-label={`Remove reference portrait ${index + 1}`}
                        className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground opacity-0 transition-opacity duration-150 group-hover/thumb:opacity-100 focus-visible:opacity-100 focus-ring pointer-coarse:opacity-100 disabled:pointer-events-none"
                        disabled={isLoading}
                        onClick={() => handleRemoveImage(index)}
                        title="Remove angle"
                        type="button"
                      >
                        <CloseIcon aria-hidden="true" className="size-2.5" />
                      </button>
                    </div>
                  )
                })}

                {remainingAngles > 0 && (
                  <button
                    aria-label={`Add reference portrait angle (${remainingAngles} of ${MAX_REFERENCE_IMAGES} left)`}
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-[background-color,color,scale] duration-150 hover:bg-accent hover:text-foreground focus-ring active:scale-95 disabled:pointer-events-none disabled:opacity-40"
                    disabled={isLoading}
                    onClick={() => addFileInputRef.current?.click()}
                    title={`Add angle (${remainingAngles} of ${MAX_REFERENCE_IMAGES} left)`}
                    type="button"
                  >
                    <AddIcon aria-hidden="true" className="size-3.5" />
                  </button>
                )}
              </div>
            )}

            <InputNode.MediaActions>
              {!hasMultipleImages && remainingAngles > 0 && (
                <StepAction
                  disabled={isLoading}
                  icon={<AddIcon aria-hidden="true" />}
                  onClick={() => addFileInputRef.current?.click()}
                  size="compact"
                  title={`Add up to ${remainingAngles} more photos of the same person for better likeness`}
                  variant="raised"
                >
                  Add angle
                </StepAction>
              )}
              {hasMultipleImages && activeIndex > 0 && (
                <StepAction
                  disabled={isLoading}
                  icon={<CheckIcon aria-hidden="true" />}
                  onClick={handlePromotePrimary}
                  size="compact"
                  title="Use this angle as the primary portrait"
                  variant="raised"
                >
                  Primary
                </StepAction>
              )}
              <StepAction
                disabled={isLoading}
                icon={<SwapIcon aria-hidden="true" />}
                onClick={() => replaceFileInputRef.current?.click()}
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
            hint={`Up to ${MAX_REFERENCE_IMAGES} angles of the same person · click to browse`}
            icon={<UploadIcon aria-hidden="true" className="size-5" />}
            onClick={() => addFileInputRef.current?.click()}
            title="Drop reference portraits"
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
              aria-label="Skip casting and generate a character sheet directly from these photos"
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
          disabled={!activeSelfieImage || isLoading}
          icon={<ProceedIcon aria-hidden="true" />}
          isLoading={isLoading}
          loadingLabel="Casting…"
          type="submit"
        >
          {isDirectCastMode
            ? hasDirectCastRun
              ? "Regenerate sheet"
              : "Generate sheet"
            : hasRun
              ? "Recast"
              : "Generate cast"}
        </StepAction>
      </div>
    </InputNode.Root>
  )
})
