"use client"

import { useAtom, useAtomValue, useSetAtom } from "jotai"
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
import { StepAction } from "@/components/canvas/step-action/step-action"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  burstRunAtom,
  castVariantNumbersAtom,
  enabledBurstIdsAtom,
  sceneBriefAtom,
  sceneCameraReportStatusAtom,
  sceneDirectorNotesAtom,
  sceneImagesAtom,
  sceneStyleBlendAtom,
  sceneStyleRolesAtom,
  toggleBurstMethodAtom,
} from "@/lib/atoms"
import {
  AddIcon,
  CheckIcon,
  CloseIcon,
  ExpandIcon,
  ProceedIcon,
  RegenerateIcon,
  SceneDigestIcon,
  SwapIcon,
  UploadIcon,
  VividnessIcon,
} from "@/lib/icons"
import {
  CAMERA_BURST_DEFINITIONS,
  CAMERA_BURSTS_META_LABEL,
  MAX_SCENE_IMAGES,
  SCENE_BRIEF_MAX_LENGTH,
  SCENE_DIGEST_BURST_DEFINITION,
  SCENE_DIGEST_BURST_ID,
  SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH,
  SCENE_DIGEST_META_LABEL,
  SCENE_STYLE_BLEND_MAX_LENGTH,
} from "@/lib/pipeline/constants"
import { isRunInFlight } from "@/lib/runs"
import { cn } from "@/lib/utils"

const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp"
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
 * Step 06 · Scene Setup node inside `group-scene`.
 * Houses the Scene Visual Still / Mood Board dropzone (1 still or 2–6 mood
 * board style refs), the AI-analysed Style blend drawer in mood board mode,
 * dramatic brief textarea, burst method switches, and burst shooting button.
 */
export const SceneInputNode = memo(function SceneInputNode() {
  const {
    addSceneImages,
    reanalyzeSceneStill,
    removeSceneImage,
    replaceSceneImage,
    runBurstShooting,
    setPrimarySceneImage,
    setSceneStyleBlend,
  } = useCanvasActions()

  const sceneImages = useAtomValue(sceneImagesAtom)
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const [sceneDirectorNotes, setSceneDirectorNotes] = useAtom(
    sceneDirectorNotesAtom
  )
  const sceneStyleBlend = useAtomValue(sceneStyleBlendAtom)
  const sceneStyleRoles = useAtomValue(sceneStyleRolesAtom)
  const analysisStatus = useAtomValue(sceneCameraReportStatusAtom)
  const castVariantNumbers = useAtomValue(castVariantNumbersAtom)
  const { error, hasRun, isLoading, isWaiting } = useAtomValue(
    selectBurstInputState
  )
  const enabledBurstIds = useAtomValue(enabledBurstIdsAtom)
  const toggleBurstMethod = useSetAtom(toggleBurstMethodAtom)

  const [styleOpen, setStyleOpen] = useState(false)
  const [directorNotesOpen, setDirectorNotesOpen] = useState(false)
  const replaceIndexRef = useRef<number>(0)
  const addFileInputRef = useRef<HTMLInputElement | null>(null)
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null)
  const methodsLabelId = useId()
  const styleFieldId = useId()
  const directorNotesFieldId = useId()

  const primarySceneImage = sceneImages[0] ?? null
  const isMoodBoard = sceneImages.length > 1
  const remainingSlots = MAX_SCENE_IMAGES - sceneImages.length
  const isAnalyzingStyle = isMoodBoard && analysisStatus === "analyzing"
  const hasStyleError = isMoodBoard && analysisStatus === "error"
  const roleByImageIndex = new Map(
    sceneStyleRoles.map((entry) => [entry.imageIndex, entry])
  )

  const castCount = castVariantNumbers.length
  const enabledCount = enabledBurstIds.length
  const enabledCameraCount = enabledBurstIds.filter(
    (id) => id !== SCENE_DIGEST_BURST_ID
  ).length
  const isSceneDigestEnabled = enabledBurstIds.includes(SCENE_DIGEST_BURST_ID)
  const isSceneDigestOnly = isSceneDigestEnabled && enabledCameraCount === 0
  const hasSceneInput = isSceneDigestOnly
    ? Boolean(primarySceneImage) || sceneBrief.trim().length > 0
    : Boolean(primarySceneImage)
  const submitLabel =
    enabledCount === 0
      ? "Select a burst method"
      : `${hasRun ? "Reshoot" : "Shoot"} ${enabledCount} ${enabledCount === 1 ? "burst" : "bursts"}`

  async function handleAddFiles(files: File[]) {
    const valid = files.filter((file) => file.type.startsWith("image/"))
    if (valid.length === 0 || remainingSlots <= 0) return
    await addSceneImages(valid)
  }

  function openReplacePicker(index: number) {
    replaceIndexRef.current = index
    replaceFileInputRef.current?.click()
  }

  async function handleReplaceChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (file) {
      await replaceSceneImage(replaceIndexRef.current, file)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runBurstShooting()
  }

  const moodBoardGridClass =
    sceneImages.length === 2
      ? "grid-cols-2 grid-rows-1"
      : sceneImages.length <= 4
        ? "grid-cols-2 grid-rows-2"
        : "grid-cols-3 grid-rows-2"

  return (
    <InputNode.Root onSubmit={handleSubmit}>
      <input
        accept={ACCEPTED_IMAGE_TYPES}
        aria-label="Replace scene image"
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
        ariaLabel="Upload a 16:9 scene still or 2 to 6 mood board style references"
        className="aspect-video shrink-0"
        disabled={isLoading}
        fileInputRef={addFileInputRef}
        multiple
        onFilesSelected={handleAddFiles}
      >
        {isMoodBoard ? (
          <>
            <div
              aria-label={`Scene mood board with ${sceneImages.length} style references`}
              className={cn(
                "grid h-full w-full gap-0.5 bg-background/70 p-0.5",
                moodBoardGridClass
              )}
              role="group"
            >
              {sceneImages.map((imageUrl, index) => {
                const contribution = roleByImageIndex.get(index + 1)
                const isThreeTileHero =
                  sceneImages.length === 3 && index === 0
                return (
                  <div
                    className={cn(
                      "group/tile relative min-h-0 min-w-0 overflow-hidden bg-secondary",
                      isThreeTileHero && "row-span-2"
                    )}
                    key={`${imageUrl.slice(0, 64)}-${imageUrl.length}-${index}`}
                    title={
                      contribution
                        ? `#${index + 1} ${contribution.role}: ${contribution.contribution}`
                        : index === 0
                          ? "Mood board reference 1 (Primary)"
                          : `Mood board reference ${index + 1}`
                    }
                  >
                    <ProgressiveImage
                      alt={`Mood board reference ${index + 1} of ${sceneImages.length}`}
                      height={225}
                      sizes="200px"
                      src={imageUrl}
                      width={400}
                    />

                    <div className="pointer-events-none absolute bottom-1 left-1 flex max-w-[calc(100%-0.5rem)] items-center gap-1">
                      <span className="truncate rounded-full bg-scrim/70 px-1.5 py-0.5 text-[10px] leading-none font-medium text-white tabular-nums backdrop-blur-xs">
                        {contribution
                          ? `${index + 1} · ${contribution.role}`
                          : index === 0
                            ? "1 · Primary"
                            : String(index + 1)}
                      </span>
                    </div>

                    <div className="absolute top-1 right-1 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover/tile:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
                      {index > 0 && (
                        <button
                          aria-label={`Set mood board reference ${index + 1} as primary`}
                          className="inline-flex size-5 items-center justify-center rounded-full bg-scrim/75 text-white transition-colors hover:bg-primary hover:text-primary-foreground focus-ring disabled:pointer-events-none"
                          disabled={isLoading}
                          onClick={() => setPrimarySceneImage(index)}
                          title="Set as primary anchor (#1)"
                          type="button"
                        >
                          <CheckIcon aria-hidden="true" className="size-3" />
                        </button>
                      )}
                      <button
                        aria-label={`Replace mood board reference ${index + 1}`}
                        className="inline-flex size-5 items-center justify-center rounded-full bg-scrim/75 text-white transition-colors hover:bg-primary hover:text-primary-foreground focus-ring disabled:pointer-events-none"
                        disabled={isLoading}
                        onClick={() => openReplacePicker(index)}
                        title={`Replace reference ${index + 1}`}
                        type="button"
                      >
                        <SwapIcon aria-hidden="true" className="size-3" />
                      </button>
                      <button
                        aria-label={`Remove mood board reference ${index + 1}`}
                        className="inline-flex size-5 items-center justify-center rounded-full bg-scrim/75 text-white transition-colors hover:bg-destructive hover:text-destructive-foreground focus-ring disabled:pointer-events-none"
                        disabled={isLoading}
                        onClick={() => removeSceneImage(index)}
                        title={`Remove reference ${index + 1}`}
                        type="button"
                      >
                        <CloseIcon aria-hidden="true" className="size-3" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5">
              <Badge className="tabular-nums" variant="solid">
                Mood board · {sceneImages.length}/{MAX_SCENE_IMAGES}
              </Badge>
            </div>

            {remainingSlots > 0 && (
              <InputNode.MediaActions>
                <StepAction
                  disabled={isLoading}
                  icon={<AddIcon aria-hidden="true" />}
                  onClick={() => addFileInputRef.current?.click()}
                  size="compact"
                  title={`Add up to ${remainingSlots} more mood board style references`}
                  variant="raised"
                >
                  Add ref
                </StepAction>
              </InputNode.MediaActions>
            )}
          </>
        ) : primarySceneImage ? (
          <>
            <ProgressiveImage
              alt="Uploaded 16:9 scene visual still"
              height={450}
              sizes="400px"
              src={primarySceneImage}
              width={800}
            />
            <InputNode.MediaActions>
              {remainingSlots > 0 && (
                <StepAction
                  disabled={isLoading}
                  icon={<AddIcon aria-hidden="true" />}
                  onClick={() => addFileInputRef.current?.click()}
                  size="compact"
                  title="Add more images to switch to a multi-image visual mood board"
                  variant="raised"
                >
                  Add ref
                </StepAction>
              )}
              <StepAction
                disabled={isLoading}
                icon={<SwapIcon aria-hidden="true" />}
                onClick={() => openReplacePicker(0)}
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
            hint={
              isSceneDigestOnly
                ? `Optional for Scene Digest · 1 still or up to ${MAX_SCENE_IMAGES} mood board refs`
                : `1 location still or up to ${MAX_SCENE_IMAGES} mood board refs · click to browse`
            }
            icon={<UploadIcon aria-hidden="true" className="size-5" />}
            onClick={() => addFileInputRef.current?.click()}
            title="Drop scene still or mood board"
          />
        )}
      </InputNode.Dropzone>

      {/* Style blend drawer, dramatic brief, and optional Director notes share the middle band so expanding drawers never crushes or overflows the brief input. */}
      <div
        className={cn(
          "-m-1 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-y-contain p-1",
          (styleOpen || directorNotesOpen) && "nowheel"
        )}
      >
        {/* Mood Board Visual Style Blend Bar (shown when 2+ scene images are uploaded) */}
        {isMoodBoard && (
          <section
            className={cn(
              "studio-tile shrink-0",
              isAnalyzingStyle && "generating-border"
            )}
          >
            <div className="flex h-9 items-center gap-2 pr-1.5 pl-3">
              <button
                aria-controls={styleOpen ? styleFieldId : undefined}
                aria-expanded={styleOpen}
                className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full text-left focus-ring"
                onClick={() => setStyleOpen((open) => !open)}
                type="button"
              >
                <VividnessIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <span className="shrink-0 text-xs font-medium text-foreground">
                  Style blend
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {sceneStyleBlend ||
                    (isAnalyzingStyle ? "" : "Blended visual world")}
                </span>
                <ExpandIcon
                  aria-hidden="true"
                  className={cn(
                    "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
                    styleOpen && "rotate-180"
                  )}
                />
              </button>

              {isAnalyzingStyle && (
                <span
                  className="flex items-center gap-1.5 pr-1.5 text-xs text-foreground"
                  role="status"
                >
                  <Spinner size="xs" />
                  <span className="text-shimmer">Analysing…</span>
                </span>
              )}
              {hasStyleError && (
                <span className="flex items-center gap-1.5">
                  <span className="text-xs text-destructive" role="alert">
                    Read failed
                  </span>
                  <StepAction
                    disabled={isLoading}
                    icon={<RegenerateIcon aria-hidden="true" />}
                    onClick={() => void reanalyzeSceneStill()}
                    size="compact"
                    variant="raised"
                  >
                    Try again
                  </StepAction>
                </span>
              )}
              {!isAnalyzingStyle && !hasStyleError && (
                <StepAction
                  disabled={isLoading}
                  icon={<RegenerateIcon aria-hidden="true" />}
                  onClick={() => void reanalyzeSceneStill()}
                  size="compact"
                  variant="raised"
                >
                  Re-analyse
                </StepAction>
              )}
            </div>

            {styleOpen && (
              <div className="space-y-1.5 px-1.5 pb-1.5">
                {sceneStyleRoles.length > 0 && (
                  <div className="flex flex-wrap gap-1 px-1">
                    {sceneStyleRoles.map((item) => (
                      <span
                        className="rounded-full bg-raised px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums"
                        key={item.imageIndex}
                        title={item.contribution}
                      >
                        #{item.imageIndex} {item.role}
                      </span>
                    ))}
                  </div>
                )}
                <label className="sr-only" htmlFor={styleFieldId}>
                  Blended mood board visual style (editable)
                </label>
                <Textarea
                  className="nowheel max-h-24 min-h-14"
                  disabled={isLoading}
                  id={styleFieldId}
                  maxLength={SCENE_STYLE_BLEND_MAX_LENGTH}
                  onChange={(event) => setSceneStyleBlend(event.target.value)}
                  placeholder="Blended visual style: architecture, textures, lighting, atmosphere, and color palette…"
                  rows={3}
                  value={sceneStyleBlend}
                />
              </div>
            )}
          </section>
        )}

        {/* Dramatic Brief / Verbatim Screenplay Textarea */}
        <div className="flex min-h-24 flex-1 flex-col">
          <label className="sr-only" htmlFor="canvas-scene-brief">
            {isSceneDigestEnabled
              ? "Full screenplay scene to summarize visually (sluglines, action, dialogue)"
              : isMoodBoard
                ? "Scene setting, character action, wardrobe changes, or how to blend the mood board (optional)"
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
                ? "Paste the full screenplay scene (sluglines, action, dialogue) to summarize visually…"
                : isMoodBoard
                  ? "Action, setting details, wardrobe overrides, or mood board notes (optional)…"
                  : "Action, wardrobe/look changes, blocking, or other notes (optional)…"
            }
            value={sceneBrief}
          />
        </div>

        {/* Optional Director Notes (look note, up to 600 chars) for Burst G Scene Digest */}
        {isSceneDigestEnabled && (
          <section className="studio-tile shrink-0">
            <div className="flex h-9 items-center gap-2 pr-2.5 pl-3">
              <button
                aria-controls={
                  directorNotesOpen ? directorNotesFieldId : undefined
                }
                aria-expanded={directorNotesOpen}
                className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full text-left focus-ring"
                onClick={() => setDirectorNotesOpen((open) => !open)}
                type="button"
              >
                <SceneDigestIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <span className="shrink-0 text-xs font-medium text-foreground">
                  Director notes
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {sceneDirectorNotes.trim() || "Optional look note"}
                </span>
                <ExpandIcon
                  aria-hidden="true"
                  className={cn(
                    "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
                    directorNotesOpen && "rotate-180"
                  )}
                />
              </button>
            </div>

            {directorNotesOpen && (
              <div className="px-1.5 pb-1.5">
                <label className="sr-only" htmlFor={directorNotesFieldId}>
                  Director notes (optional look note, up to{" "}
                  {SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH} characters)
                </label>
                <Textarea
                  className="nowheel max-h-20 min-h-12"
                  disabled={isLoading}
                  id={directorNotesFieldId}
                  maxLength={SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH}
                  onChange={(event) =>
                    setSceneDirectorNotes(
                      event.target.value.slice(
                        0,
                        SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH
                      )
                    )
                  }
                  placeholder="Optional look note, lens feel, color or lighting emphasis (max 600 chars)…"
                  rows={2}
                  value={sceneDirectorNotes}
                />
              </div>
            )}
          </section>
        )}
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
            !hasSceneInput ||
            castCount === 0 ||
            enabledCount === 0 ||
            isLoading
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
