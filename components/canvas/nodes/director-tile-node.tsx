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
import { LiveDot } from "@/components/ui/live-dot"
import { directorRunAtom, getDirectorItemAtom } from "@/lib/atoms"
import type { DirectorTileNodeData } from "@/lib/canvas/build-graph"
import { UpscaleIcon } from "@/lib/icons"
import {
  DIRECTOR_DEFAULT_DURATION_SECONDS,
  DIRECTOR_UPSCALE_RESOLUTION,
  DIRECTOR_VIDEO_RESOLUTION,
} from "@/lib/pipeline/constants"
import type { DirectorVideoResultItem } from "@/lib/pipeline/types"

/** Which visual state a {@link DirectorTileNode} is currently in. */
type DirectorTileStatus =
  "directing" | "error" | "generating" | "idle" | "ready"

/** Run-level state shared by all three tiles before the agent's plan arrives. */
interface DirectorRunTileState {
  durationSeconds: number
  posterUrl: string | null
  prePlanMessage: string | undefined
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
    runError: run?.status === "error" ? run.error : undefined,
    startedAt: run?.startedAt,
    status:
      run?.status === "waiting" || run?.status === "directing"
        ? "directing"
        : "other",
  }),
  (a, b) =>
    a.durationSeconds === b.durationSeconds &&
    a.posterUrl === b.posterUrl &&
    a.prePlanMessage === b.prePlanMessage &&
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
  if (video?.status === "ready" && video.videoUrl) return "ready"
  if (video?.status === "generating") return "generating"
  if (isPrePlan) return "directing"
  if (video?.status === "error") return "error"
  if (!video && runError) return "error"
  return "idle"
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
    // Unreachable: the caller only renders this component when `status !== "ready"`.
    case "ready":
      return null
    case "generating":
      return (
        <TileNode.Placeholder
          backdropImageUrl={posterUrl}
          code={code}
          mode="generating"
          startedAt={video?.startedAt}
          subtitle={`Rendering ${durationSeconds}s draft · ${DIRECTOR_VIDEO_RESOLUTION}`}
          title={video?.styleLabel ?? defaultTitle}
        />
      )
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

/** Props for {@link DirectorTileReadyBody}. */
interface DirectorTileReadyBodyProps {
  code: string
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
  onRetry,
  onUpscale,
  posterUrl,
  variationNumber,
  video,
}: DirectorTileReadyBodyProps) {
  const isDetailVisible = useCanvasDetailVisible()

  const isUpscaling = video.upscaleStatus === "generating"
  const upscaledVideoUrl =
    video.upscaleStatus === "ready" ? video.upscaledVideoUrl : undefined
  const hasUpscaleError = video.upscaleStatus === "error"
  const canUpscale =
    Boolean(video.draftId && video.draftModelId) &&
    !isUpscaling &&
    !upscaledVideoUrl
  const resolution = upscaledVideoUrl
    ? DIRECTOR_UPSCALE_RESOLUTION
    : DIRECTOR_VIDEO_RESOLUTION

  return (
    <>
      <TileNode.Media>
        <CanvasVideo
          isBurstMonitor={false}
          label={upscaledVideoUrl ? resolution : "draft"}
          posterUrl={posterUrl}
          src={upscaledVideoUrl ?? video.videoUrl ?? ""}
        />

        <div className="pointer-events-none absolute top-2.5 left-2.5">
          <TileNode.Badge variant="solid">
            <span>{code}</span>
            <span className="opacity-45">·</span>
            {isUpscaling ? (
              <>
                <LiveDot size="sm" />
                <span>Upscaling</span>
              </>
            ) : (
              <span>{resolution}</span>
            )}
          </TileNode.Badge>
        </div>

        <TileNode.Actions>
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
          ) : upscaledVideoUrl ? (
            <>
              Final · {resolution} · {video.durationSeconds}s
            </>
          ) : (
            <>
              Draft · {resolution} · {video.durationSeconds}s
            </>
          )}
        </TileNode.Subtitle>

        {isDetailVisible && hasUpscaleError && video.upscaleError && (
          <p
            className="mt-1 line-clamp-3 text-xs text-destructive"
            role="alert"
          >
            {DIRECTOR_UPSCALE_RESOLUTION} upscale failed: {video.upscaleError}
          </p>
        )}

        {isDetailVisible && video.stageArchitecture && (
          <p className="mt-2 line-clamp-[12] text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
            {video.stageArchitecture}
          </p>
        )}
      </TileNode.Footer>
    </>
  )
}

/**
 * Step 08 · One of three 16:9 Seedance 2.5 480p draft tiles (`V1`–`V3`) inside
 * `group-director`, each rendered from a distinct Epic Director variation.
 *
 * Subscribes only to its own variation atom slice so streaming completions
 * re-render only the finished tile.
 */
export const DirectorTileNode = memo(function DirectorTileNode({
  data,
}: NodeProps) {
  const { variationNumber } = data as DirectorTileNodeData
  const code = `V${variationNumber}`
  const defaultTitle = `Variation ${variationNumber}`

  const { retryDirectorVideo, upscaleDirectorVideo } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const video = useAtomValue(getDirectorItemAtom(variationNumber))
  const runState = useAtomValue(selectDirectorRunTileState)

  const status = resolveDirectorTileStatus({
    isPrePlan: runState.status === "directing",
    runError: runState.runError,
    video,
  })
  const durationSeconds = video?.durationSeconds ?? runState.durationSeconds

  function handleRetry() {
    void retryDirectorVideo(variationNumber)
  }

  function handleUpscale() {
    void upscaleDirectorVideo(variationNumber)
  }

  return (
    <TileNode.Root isDetailVisible={isDetailVisible}>
      {status === "ready" && video?.videoUrl ? (
        <DirectorTileReadyBody
          code={code}
          onRetry={handleRetry}
          onUpscale={handleUpscale}
          posterUrl={runState.posterUrl}
          variationNumber={variationNumber}
          video={video}
        />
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
  )
})
