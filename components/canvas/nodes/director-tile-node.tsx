"use client"

import type { NodeProps } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { CanvasVideo } from "@/components/canvas/media/canvas-video"
import { ElapsedTimer } from "@/components/canvas/media/generating-placeholder"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  directorRunAtom,
  getDirectorItemAtom,
  getDirectorTakeItemAtom,
} from "@/lib/atoms"
import type { DirectorTileNodeData } from "@/lib/canvas/build-graph"
import { resolveTileStatus } from "@/lib/canvas/tile-status"
import { isDraftReady } from "@/lib/runs/asset-machine"
import { isRunPrePlan } from "@/lib/runs/run-machine"
import { DiscussIcon, UpscaleIcon } from "@/lib/icons"
import {
  DIRECTOR_DEFAULT_DURATION_SECONDS,
  DIRECTOR_UPSCALE_RESOLUTION,
  DIRECTOR_VIDEO_RESOLUTION,
  isBurstVideoDraftResolutionForModel,
  resolveVideoModelOption,
} from "@/lib/pipeline/constants"
import type { DirectorVideoResultItem } from "@/lib/pipeline/types"

/** Which visual state a {@link DirectorTileNode} is currently in. */
type DirectorTileStatus =
  "directing" | "error" | "generating" | "idle" | "prompts" | "ready"

/** Run-level state shared by both tiles before the agent's plan arrives. */
interface DirectorRunTileState {
  durationSeconds: number
  posterUrl: string | null
  prePlanMessage: string | undefined
  promptsOnly: boolean
  runError: string | undefined
  startedAt: number | undefined
  status: "directing" | "other"
}

const selectDirectorRunTileState = selectAtom(
  directorRunAtom,
  (run): DirectorRunTileState => ({
    durationSeconds:
      run?.inputs?.durationSeconds ?? DIRECTOR_DEFAULT_DURATION_SECONDS,
    posterUrl: run?.inputs?.frames[0]?.imageUrl ?? null,
    prePlanMessage: run?.message,
    promptsOnly: run?.promptsOnly ?? false,
    runError: run?.status === "error" ? run.error : undefined,
    startedAt: run?.startedAt,
    status: isRunPrePlan(run) ? "directing" : "other",
  }),
  (a, b) =>
    a.durationSeconds === b.durationSeconds &&
    a.posterUrl === b.posterUrl &&
    a.prePlanMessage === b.prePlanMessage &&
    a.promptsOnly === b.promptsOnly &&
    a.runError === b.runError &&
    a.startedAt === b.startedAt &&
    a.status === b.status
)

/**
 * Resolves a tile's visual state: ready beats generating beats the shared
 * pre-plan phase beats error (a per-draft error, or a run-level error that
 * happened before the agent produced any drafts).
 */
function resolveDirectorTileStatus(options: {
  isPrePlan: boolean
  runError: string | undefined
  video: DirectorVideoResultItem | null
}): DirectorTileStatus {
  const { isPrePlan, runError, video } = options
  if (isDraftReady(video)) return "ready"
  if (video?.status === "ready" && video.promptJsonUrl) return "prompts"
  return resolveTileStatus({
    asset: video,
    isPrePlan,
    isReady: false,
    runError: Boolean(runError),
  })
}

/** Props for {@link DirectorTilePlaceholder}. */
interface DirectorTilePlaceholderProps {
  code: string
  defaultTitle: string
  durationSeconds: number
  onRetry: (() => void) | undefined
  posterUrl: string | null
  runState: DirectorRunTileState
  status: DirectorTileStatus
  video: DirectorVideoResultItem | null
}

/** Maps a non-ready status to the right {@link TileNode.Placeholder} props. */
function DirectorTilePlaceholder({
  code,
  defaultTitle,
  durationSeconds,
  onRetry,
  posterUrl,
  runState,
  status,
  video,
}: DirectorTilePlaceholderProps) {
  switch (status) {
    // Unreachable: the caller renders dedicated bodies for these statuses.
    case "prompts":
    case "ready":
      return null
    case "generating": {
      const targetResolution =
        video?.resolution ??
        resolveVideoModelOption(video?.videoModel).directorResolution
      const isDraftRender = isBurstVideoDraftResolutionForModel(
        targetResolution,
        video?.videoModel
      )
      return (
        <TileNode.Placeholder
          backdropImageUrl={posterUrl}
          code={code}
          mode="generating"
          startedAt={video?.startedAt}
          subtitle={
            runState.promptsOnly
              ? "Saving prompt files"
              : `Rendering ${durationSeconds}s ${isDraftRender ? "draft" : "video"} · ${targetResolution}`
          }
          title={video?.styleLabel ?? defaultTitle}
        />
      )
    }
    case "directing":
      return (
        <TileNode.Placeholder
          backdropImageUrl={posterUrl}
          code={code}
          mode="directing"
          startedAt={runState.startedAt}
          subtitle={runState.prePlanMessage ?? "Epic Director is planning…"}
          title={defaultTitle}
        />
      )
    case "error":
      return (
        <TileNode.Placeholder
          code={code}
          error={video?.error ?? runState.runError}
          mode="error"
          onRetry={video ? onRetry : undefined}
          title={video?.styleLabel ?? defaultTitle}
        />
      )
    case "idle":
      return (
        <TileNode.Placeholder
          code={code}
          mode="idle"
          subtitle="Pick stills, add a brief, then direct the drafts."
          title={defaultTitle}
        />
      )
  }
}

/** Body for a variation whose prompts were saved without rendering a video. */
function DirectorTilePromptsBody({
  code,
  video,
}: {
  code: string
  video: DirectorVideoResultItem
}) {
  return (
    <>
      <TileNode.Media>
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-card px-4 text-center">
          <TileNode.Badge variant="solid">
            <span>{code}</span>
            <span className="opacity-45">·</span>
            <span>Prompts only</span>
          </TileNode.Badge>
          <div className="flex gap-2">
            <a
              className={buttonVariants({ size: "xs", variant: "secondary" })}
              download
              href={video.promptTxtUrl}
              rel="noreferrer"
              target="_blank"
            >
              Prompt .txt
            </a>
            <a
              className={buttonVariants({ size: "xs", variant: "secondary" })}
              download
              href={video.promptJsonUrl}
              rel="noreferrer"
              target="_blank"
            >
              Request .json
            </a>
          </div>
        </div>
      </TileNode.Media>

      <TileNode.Footer layout="column">
        <TileNode.Title>{video.styleLabel}</TileNode.Title>
        <TileNode.Subtitle>
          Saved · {video.durationSeconds}s · no video rendered
        </TileNode.Subtitle>
      </TileNode.Footer>
    </>
  )
}

/** Props for {@link DirectorTileReadyBody}. */
interface DirectorTileReadyBodyProps {
  code: string
  onDiscuss: () => void
  onRetry: () => void
  onUpscale: () => void
  posterUrl: string | null
  variationNumber: number
  video: DirectorVideoResultItem
}

/**
 * Ready-state video + footer for an Epic Director draft tile. The 480p draft
 * keeps playing while its 1080p completion renders, then the finished clip
 * replaces it. Drafts without a fal `draftId` cannot be upscaled.
 */
function DirectorTileReadyBody({
  code,
  onDiscuss,
  onRetry,
  onUpscale,
  posterUrl,
  variationNumber,
  video,
}: DirectorTileReadyBodyProps) {
  const isUpscaling = video.upscaleStatus === "generating"
  const upscaledVideoUrl =
    video.upscaleStatus === "ready" ? video.upscaledVideoUrl : undefined
  const hasUpscaleError = video.upscaleStatus === "error"
  const canUpscale =
    Boolean(video.draftId && video.draftModelId) &&
    !isUpscaling &&
    !upscaledVideoUrl
  const baseResolution =
    video.resolution ??
    (video.videoModel
      ? resolveVideoModelOption(video.videoModel).directorResolution
      : DIRECTOR_VIDEO_RESOLUTION)
  const isBaseDraft =
    Boolean(video.draftId) ||
    isBurstVideoDraftResolutionForModel(baseResolution, video.videoModel)
  const resolution = upscaledVideoUrl
    ? DIRECTOR_UPSCALE_RESOLUTION
    : baseResolution
  const isFinal = Boolean(upscaledVideoUrl) || !isBaseDraft

  return (
    <>
      <TileNode.Media>
        <CanvasVideo
          isBurstMonitor={false}
          label={isFinal ? resolution : "draft"}
          posterUrl={posterUrl}
          src={upscaledVideoUrl ?? video.videoUrl ?? ""}
        />

        <div className="pointer-events-none absolute top-2.5 left-2.5">
          <TileNode.Badge variant="solid">
            <span>{code}</span>
            <span className="opacity-45">·</span>
            {isUpscaling ? (
              <>
                <Spinner label="Upscaling to 1080p" size="xs" />
                <span className="text-shimmer">Upscaling</span>
              </>
            ) : (
              <span>{resolution}</span>
            )}
          </TileNode.Badge>
        </div>

        <TileNode.Actions>
          <TileNode.ActionButton
            aria-label={`Discuss Director variation ${variationNumber} with the director`}
            onClick={onDiscuss}
            title="Discuss with the director"
          >
            <DiscussIcon aria-hidden="true" />
          </TileNode.ActionButton>
          {canUpscale && (
            <TileNode.ActionButton
              aria-label={`${hasUpscaleError ? "Retry upscaling" : "Upscale"} Director variation ${variationNumber} to ${DIRECTOR_UPSCALE_RESOLUTION}`}
              onClick={onUpscale}
              title={`${hasUpscaleError ? "Retry upscale" : "Upscale"} to ${DIRECTOR_UPSCALE_RESOLUTION}`}
            >
              <UpscaleIcon aria-hidden="true" />
            </TileNode.ActionButton>
          )}
          <TileNode.RegenerateAction
            label={`Regenerate Director variation ${variationNumber}`}
            onClick={onRetry}
          />
        </TileNode.Actions>
      </TileNode.Media>

      <TileNode.Footer layout="column">
        <TileNode.Title>{video.styleLabel}</TileNode.Title>
        <TileNode.Subtitle>
          {isUpscaling ? (
            <>
              Rendering {DIRECTOR_UPSCALE_RESOLUTION} ·{" "}
              <ElapsedTimer startedAt={video.upscaleStartedAt} />
            </>
          ) : isFinal ? (
            <>
              Final · {resolution} · {video.durationSeconds}s
            </>
          ) : (
            <>
              Draft · {resolution} · {video.durationSeconds}s
            </>
          )}
        </TileNode.Subtitle>
      </TileNode.Footer>
    </>
  )
}

/** Props for {@link DirectorNotesCard}. */
interface DirectorNotesCardProps {
  isDetailVisible: boolean
  isDirecting: boolean
  video: DirectorVideoResultItem | null
}

/**
 * Second module under each draft tile: the variation's stage architecture and
 * any upscale error. Keeping the notes in their own module lets the draft
 * itself stay a standard 16:9 tile that lines up with Bursts.
 */
function DirectorNotesCard({
  isDetailVisible,
  isDirecting,
  video,
}: DirectorNotesCardProps) {
  const upscaleError =
    video?.upscaleStatus === "error" ? video.upscaleError : undefined
  const stageArchitecture = video?.stageArchitecture

  return (
    <div className="studio-tile flex h-full w-full flex-col gap-1.5 overflow-hidden p-2.5">
      <p className="flex h-6 shrink-0 items-center text-xs font-medium text-muted-foreground">
        Stage notes
      </p>

      {isDetailVisible && upscaleError && (
        <p
          className="line-clamp-3 shrink-0 rounded-inset bg-destructive/10 px-2.5 py-2 text-xs text-destructive"
          role="alert"
        >
          {DIRECTOR_UPSCALE_RESOLUTION} upscale failed: {upscaleError}
        </p>
      )}

      {stageArchitecture ? (
        isDetailVisible && (
          <p className="nowheel min-h-0 flex-1 overflow-y-auto text-xs leading-5 whitespace-pre-line text-muted-foreground">
            {stageArchitecture}
          </p>
        )
      ) : (
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-inset bg-card px-4 text-center">
          {isDirecting && (
            <div aria-hidden="true" className="canvas-shimmer-sweep" />
          )}
          {isDetailVisible && (
            <p
              className={
                isDirecting
                  ? "text-shimmer relative z-10 text-xs text-foreground"
                  : "text-xs text-muted-foreground"
              }
            >
              {isDirecting
                ? "Planning blocking and camera notes…"
                : "Blocking and camera notes appear once this variation is planned."}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Step 10 · One of two 16:9 Director video tiles (`V1`–`V2`) inside
 * `group-director`: `V1` is the continuous shot and `V2` is the multi-shot cut.
 * Tiles in later rows are chat takes (`Take 2` and on): drafts the director
 * rendered after the user approved a revision, beside the originals.
 *
 * Subscribes only to its own variation atom slice so streaming completions
 * re-render only the finished tile.
 */
export const DirectorTileNode = memo(function DirectorTileNode({
  data,
}: NodeProps) {
  const { takeId, takeNumber, variationNumber } = data as DirectorTileNodeData
  const isTake = takeId !== undefined
  const code = isTake
    ? `Take ${takeNumber} · V${variationNumber}`
    : `V${variationNumber}`
  const defaultTitle = `Variation ${variationNumber}`

  const { discussDirectorVideo, retryDirectorVideo, upscaleDirectorVideo } =
    useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const video = useAtomValue(
    isTake
      ? getDirectorTakeItemAtom(takeId, variationNumber)
      : getDirectorItemAtom(variationNumber)
  )
  const runState = useAtomValue(selectDirectorRunTileState)

  const status = resolveDirectorTileStatus({
    isPrePlan: !isTake && runState.status === "directing",
    runError: isTake ? undefined : runState.runError,
    video,
  })
  const durationSeconds = video?.durationSeconds ?? runState.durationSeconds

  function handleRetry() {
    void retryDirectorVideo(takeId ?? null, variationNumber)
  }

  function handleUpscale() {
    void upscaleDirectorVideo(takeId ?? null, variationNumber)
  }

  function handleDiscuss() {
    discussDirectorVideo(takeNumber ?? 1, variationNumber)
  }

  const isGenerating =
    status === "directing" ||
    status === "generating" ||
    (status === "ready" && video?.upscaleStatus === "generating")

  return (
    // Two stacked modules split by the shared 10px gap: the 16:9 draft tile on
    // top, its stage notes below. Both are `flex-1`, so each is exactly one module.
    <div className="flex h-full w-full flex-col gap-2.5">
      <div className="min-h-0 flex-1">
        <TileNode.Root
          isDetailVisible={isDetailVisible}
          isGenerating={isGenerating}
          shimmerDelayMs={(variationNumber - 1) * -450}
        >
          {status === "ready" && video?.videoUrl ? (
            <DirectorTileReadyBody
              code={code}
              onDiscuss={handleDiscuss}
              onRetry={handleRetry}
              onUpscale={handleUpscale}
              posterUrl={runState.posterUrl}
              variationNumber={variationNumber}
              video={video}
            />
          ) : status === "prompts" && video ? (
            <DirectorTilePromptsBody code={code} video={video} />
          ) : (
            <DirectorTilePlaceholder
              code={code}
              defaultTitle={defaultTitle}
              durationSeconds={durationSeconds}
              onRetry={handleRetry}
              posterUrl={runState.posterUrl}
              runState={runState}
              status={status}
              video={video}
            />
          )}
        </TileNode.Root>
      </div>

      <div className="min-h-0 flex-1">
        <DirectorNotesCard
          isDetailVisible={isDetailVisible}
          isDirecting={status === "directing"}
          video={video}
        />
      </div>
    </div>
  )
})
