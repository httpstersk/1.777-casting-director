"use client"

import { type NodeProps, Position } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo, useId } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { CanvasVideo } from "@/components/canvas/media/canvas-video"
import {
  ElapsedTimer,
  GeneratingPlaceholder,
} from "@/components/canvas/media/generating-placeholder"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { VoiceAuditionPanel } from "@/components/canvas/nodes/voice-audition-panel"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  getCharacterPerformanceNotesAtom,
  getCharacterVoiceAccentAtom,
  getCharacterVoiceAtom,
  getExtraCharacterBySlotAtom,
  getSheetStateEntryAtom,
  getUploadedCharacterSheetBySlotAtom,
  getVariantItemAtom,
  getVideoSheetAtom,
  getVoiceAuditionAtom,
} from "@/lib/atoms"
import type { VideoSheetTileNodeData } from "@/lib/canvas/build-graph"
import { UpscaleIcon, VideoSheetIcon } from "@/lib/icons"
import {
  FIRST_UPLOADED_SHEET_SLOT,
  formatBurstVideoResolutionForModel,
  formatCharacterLabel,
  PERFORMANCE_NOTES_MAX_LENGTH,
  resolveCharacterLabel,
  VIDEO_SHEET_DURATION_SECONDS,
  VIDEO_SHEET_UPSCALE_RESOLUTION,
} from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"
import {
  canUpscaleVideoSheet,
  getVideoSheetPlaybackUrl,
  hasVideoSheetUpscaleError,
  isVideoSheetBusy,
  isVideoSheetReady,
  isVideoSheetStale,
  isVideoSheetUpscaleReady,
  isVideoSheetUpscaling,
  isVoiceAuditionBusy,
} from "@/lib/video-sheets/machine"

/**
 * Empty placeholder shown in `05 · Video Sheets` before any cast members have
 * been selected or uploaded in `04 · Sheets`.
 */
export const VideoSheetEmptyNode = memo(function VideoSheetEmptyNode() {
  const isDetailVisible = useCanvasDetailVisible()

  return (
    <TileNode.Slot
      icon={<VideoSheetIcon aria-hidden="true" className="size-5" />}
      isDetailVisible={isDetailVisible}
      subtitle="Pick cast in Step 03 or upload sheets in Step 04 to design voices & 10s video sheets"
      title="No character sheets yet"
    />
  )
})

/**
 * Step 05 · Character Video Sheet tile (`400 × 572`, matching `TALL_MODULE_HEIGHT`).
 *
 * Top half (`225px`, 16:9): plays the character's 10s split-screen video sheet
 * (talking close-up on the left + simultaneous silent full-body turnaround on
 * the right), or live generating placeholder / image sheet preview.
 * Bottom half (`347px`): character header + `Use in Director` switch, inline Seed
 * Audio 1.5 voice audition panel (`A`/`B`/`C`), signature moves & vibe textarea,
 * and Generate / Update CTA.
 */
export const VideoSheetTileNode = memo(function VideoSheetTileNode({
  data,
}: NodeProps) {
  const { castIndex, variantNumber } = data as VideoSheetTileNodeData
  const imageRefTag = `@Image ${castIndex + 2}`
  const notesInputId = useId()
  const directorSwitchId = useId()

  const {
    generateCharacterVideoSheet,
    setCharacterPerformanceNotes,
    toggleVideoSheetUseInDirector,
    upscaleCharacterVideoSheet,
  } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const variant = useAtomValue(getVariantItemAtom(variantNumber))
  const extraCharacter = useAtomValue(
    getExtraCharacterBySlotAtom(variantNumber)
  )
  const uploadedSheet = useAtomValue(
    getUploadedCharacterSheetBySlotAtom(variantNumber)
  )
  const sheetEntry = useAtomValue(getSheetStateEntryAtom(variantNumber))
  const voice = useAtomValue(getCharacterVoiceAtom(variantNumber))
  const voiceAccent = useAtomValue(getCharacterVoiceAccentAtom(variantNumber))
  const audition = useAtomValue(getVoiceAuditionAtom(variantNumber))
  const videoSheet = useAtomValue(getVideoSheetAtom(variantNumber))
  const performanceNotes = useAtomValue(
    getCharacterPerformanceNotesAtom(variantNumber)
  )

  const isUploaded = variantNumber >= FIRST_UPLOADED_SHEET_SLOT
  const sheetImageUrl = isUploaded
    ? uploadedSheet?.sheetImageUrl
    : sheetEntry?.status === "ready"
      ? sheetEntry.sheetImageUrl
      : undefined
  const hasReadySheet = Boolean(sheetImageUrl)

  const label = isUploaded
    ? resolveCharacterLabel(variantNumber, uploadedSheet?.label)
    : extraCharacter
      ? resolveCharacterLabel(variantNumber, extraCharacter.label)
      : (sheetEntry?.label ??
        variant?.label ??
        formatCharacterLabel(variantNumber))

  const isReady = isVideoSheetReady(videoSheet)
  const isBusy = isVideoSheetBusy(videoSheet)
  const isAuditionBusy = isVoiceAuditionBusy(audition)
  const isUpscaling = isVideoSheetUpscaling(videoSheet)
  const isUpscaled = isVideoSheetUpscaleReady(videoSheet)
  const hasUpscaleError = hasVideoSheetUpscaleError(videoSheet)
  const canUpscale = canUpscaleVideoSheet(videoSheet)
  const isStale = isVideoSheetStale(
    videoSheet,
    sheetImageUrl,
    voice?.audioUrl,
    voiceAccent
  )
  const playbackUrl = getVideoSheetPlaybackUrl(videoSheet)
  const resolutionLabel = isUpscaled
    ? VIDEO_SHEET_UPSCALE_RESOLUTION
    : videoSheet?.resolution
      ? formatBurstVideoResolutionForModel(
          videoSheet.resolution,
          videoSheet.videoModel
        )
      : null

  const canGenerate = hasReadySheet && Boolean(voice?.audioUrl) && !isBusy

  const ctaLabel = !hasReadySheet
    ? "Waiting for image sheet…"
    : isAuditionBusy && !voice
      ? "Designing voices…"
      : !voice
        ? "Design or upload a voice first"
        : isUpscaling
          ? `Upscaling to ${VIDEO_SHEET_UPSCALE_RESOLUTION}…`
          : videoSheet?.status === "directing"
            ? "Directing video sheet…"
            : videoSheet?.status === "generating"
              ? `Rendering ${VIDEO_SHEET_DURATION_SECONDS}s video sheet…`
              : isStale
                ? "Update video sheet"
                : isReady
                  ? "Regenerate video sheet"
                  : videoSheet?.status === "error"
                    ? "Retry video sheet"
                    : `Generate video sheet (${VIDEO_SHEET_DURATION_SECONDS}s)`

  return (
    <TileNode.Root
      isDetailVisible={isDetailVisible}
      isGenerating={isBusy || isAuditionBusy}
      shimmerDelayMs={castIndex * -360}
    >
      <TileNode.Handle
        position={Position.Left}
        style={{ top: "112px" }}
        type="target"
      />

      {/* Top 16:9 media area (fixed 225px height matching MODULE_MEDIA_HEIGHT) */}
      <div className="relative h-[225px] w-full shrink-0 overflow-hidden bg-media">
        {isReady && playbackUrl ? (
          <>
            <CanvasVideo
              isBurstMonitor={false}
              label="video sheet"
              posterUrl={sheetImageUrl}
              src={playbackUrl}
            />

            <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1">
              <TileNode.Badge variant="solid">
                <span>{imageRefTag}</span>
                {isUpscaling ? (
                  <>
                    <span className="opacity-45">·</span>
                    <Spinner
                      label={`Upscaling to ${VIDEO_SHEET_UPSCALE_RESOLUTION}`}
                      size="xs"
                    />
                    <span className="text-shimmer">Upscaling</span>
                  </>
                ) : (
                  resolutionLabel && (
                    <>
                      <span className="opacity-45">·</span>
                      <span className="tabular-nums">{resolutionLabel}</span>
                    </>
                  )
                )}
              </TileNode.Badge>
              {isStale && (
                <TileNode.Badge variant="overlay">Outdated</TileNode.Badge>
              )}
            </div>

            {canUpscale && isDetailVisible && (
              <Button
                aria-label={`${hasUpscaleError ? "Retry upscaling" : "Upscale"} video sheet for ${label} to ${VIDEO_SHEET_UPSCALE_RESOLUTION}`}
                className="nodrag nopan absolute bottom-2.5 left-2.5"
                onClick={(event) => {
                  event.stopPropagation()
                  void upscaleCharacterVideoSheet(variantNumber)
                }}
                size="xs"
                title={`${hasUpscaleError ? "Retry upscale" : "Upscale"} to ${VIDEO_SHEET_UPSCALE_RESOLUTION}`}
                variant="raised"
              >
                <UpscaleIcon aria-hidden="true" />
                <span>
                  {hasUpscaleError
                    ? `Retry ${VIDEO_SHEET_UPSCALE_RESOLUTION}`
                    : `Upscale ${VIDEO_SHEET_UPSCALE_RESOLUTION}`}
                </span>
              </Button>
            )}

            <TileNode.Actions>
              <TileNode.RegenerateAction
                label={`Regenerate video sheet for ${label}`}
                onClick={() => void generateCharacterVideoSheet(variantNumber)}
              />
            </TileNode.Actions>
          </>
        ) : videoSheet?.status === "directing" ||
          videoSheet?.status === "generating" ? (
          <GeneratingPlaceholder
            aspectClassName="h-full"
            backdropImageUrl={sheetImageUrl}
            code={imageRefTag}
            isDetailVisible={isDetailVisible}
            mode={videoSheet.status}
            startedAt={videoSheet.startedAt}
            title={videoSheet.message ?? label}
          />
        ) : videoSheet?.status === "error" ? (
          <GeneratingPlaceholder
            aspectClassName="h-full"
            code={imageRefTag}
            error={videoSheet.error}
            isDetailVisible={isDetailVisible}
            mode="error"
            onRetry={() => void generateCharacterVideoSheet(variantNumber)}
            title={label}
          />
        ) : (
          <div className="relative h-full w-full">
            {sheetImageUrl ? (
              <ProgressiveImage
                alt={`Source sheet preview for ${label}`}
                className="opacity-55"
                height={450}
                sizes="400px"
                src={sheetImageUrl}
                width={800}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-secondary text-xs text-muted-foreground">
                Waiting for Step 04 image sheet…
              </div>
            )}

            <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1">
              <TileNode.Badge variant="solid">{imageRefTag}</TileNode.Badge>
              <TileNode.Badge variant="overlay">
                Left talking · Right 360°
              </TileNode.Badge>
            </div>
          </div>
        )}
      </div>

      {/* Bottom panel: header, VoiceAuditionPanel, signature moves, and CTA */}
      <div className="nodrag nopan flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden p-2.5">
        {/* Character header + Use in Director toggle */}
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <TileNode.Title>{label}</TileNode.Title>
            {isUpscaling ? (
              <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                <ElapsedTimer startedAt={videoSheet?.upscaleStartedAt} />
              </span>
            ) : hasUpscaleError ? (
              <Badge
                className="text-destructive"
                title={videoSheet?.upscaleError}
                variant="plain"
              >
                Upscale failed
              </Badge>
            ) : null}
          </div>

          <label
            className={cn(
              "flex shrink-0 items-center gap-1.5 text-[11px]",
              isReady
                ? "cursor-pointer text-muted-foreground"
                : "cursor-not-allowed text-muted-foreground/50"
            )}
            htmlFor={directorSwitchId}
            title={
              isReady
                ? "Send this character video sheet as a @Video reference to Epic Director (supported on Seedance 2.6 and HappyWan)."
                : "Generate a video sheet to include it as a reference in Epic Director."
            }
          >
            <span>Use in Director</span>
            <Switch
              checked={Boolean(videoSheet?.useInDirector)}
              disabled={!isReady}
              id={directorSwitchId}
              onCheckedChange={(checked) =>
                toggleVideoSheetUseInDirector(variantNumber, checked)
              }
            />
          </label>
        </div>

        {/* Voice binding + 3-option Seed Audio 1.5 audition panel */}
        <VoiceAuditionPanel
          hasReadySheet={hasReadySheet}
          label={label}
          variantNumber={variantNumber}
        />

        {/* Signature moves & vibe notes */}
        <div className="flex shrink-0 flex-col gap-1">
          <label
            className="text-[11px] font-medium text-muted-foreground"
            htmlFor={notesInputId}
          >
            Signature moves &amp; demeanor
          </label>
          <Textarea
            className="min-h-10 px-2.5 py-1 text-xs leading-4"
            id={notesInputId}
            maxLength={PERFORMANCE_NOTES_MAX_LENGTH}
            onChange={(event) =>
              setCharacterPerformanceNotes(variantNumber, event.target.value)
            }
            placeholder="e.g. calm & witty, dry laugh, smooth twin-blade draw during turnaround…"
            rows={2}
            value={performanceNotes}
          />
        </div>

        {/* Generate / Update Video Sheet CTA */}
        <Button
          className="w-full shrink-0"
          disabled={!canGenerate}
          onClick={() => void generateCharacterVideoSheet(variantNumber)}
          size="sm"
          variant={isReady && !isStale ? "secondary" : "default"}
        >
          {isBusy ? (
            <Spinner size="xs" />
          ) : (
            <VideoSheetIcon aria-hidden="true" />
          )}
          <span className={cn(isBusy && "text-shimmer")}>{ctaLabel}</span>
        </Button>
      </div>
    </TileNode.Root>
  )
})
