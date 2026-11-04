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
import { TileNode } from "@/components/canvas/tile/tile-node"
import { directorRunAtom, getDirectorItemAtom } from "@/lib/atoms"
import type { DirectorTileNodeData } from "@/lib/canvas/build-graph"
import {
  DIRECTOR_DEFAULT_DURATION_SECONDS,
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
  const isDetailVisible = useCanvasDetailVisible()

  switch (status) {
    // Unreachable: the caller only renders this component when `status !== "ready"`.
    case "ready":
      return null
    case "generating":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          backdropImageUrl={posterUrl}
          code={code}
          isDetailVisible={isDetailVisible}
          mode="generating"
          startedAt={video?.startedAt}
          subtitle={`Rendering ${durationSeconds}s draft · ${DIRECTOR_VIDEO_RESOLUTION}`}
          title={video?.styleLabel ?? defaultTitle}
        />
      )
    case "directing":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          backdropImageUrl={posterUrl}
          code={code}
          isDetailVisible={isDetailVisible}
          mode="directing"
          startedAt={runState.startedAt}
          subtitle={runState.prePlanMessage ?? "Epic Director is planning…"}
          title={defaultTitle}
        />
      )
    case "error":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          code={code}
          error={video?.error ?? runState.runError}
          isDetailVisible={isDetailVisible}
          mode="error"
          onRetry={video ? onRetry : undefined}
          title={video?.styleLabel ?? defaultTitle}
        />
      )
    case "idle":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          code={code}
          isDetailVisible={isDetailVisible}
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
  onInspect: () => void
  onRetry: () => void
  posterUrl: string | null
  variationNumber: number
  video: DirectorVideoResultItem
}

/** Ready-state video + footer for an Epic Director draft tile. */
function DirectorTileReadyBody({
  code,
  onInspect,
  onRetry,
  posterUrl,
  variationNumber,
  video,
}: DirectorTileReadyBodyProps) {
  const isDetailVisible = useCanvasDetailVisible()

  return (
    <>
      <TileNode.Media>
        <CanvasVideo
          isBurstMonitor={false}
          label="draft"
          posterUrl={posterUrl}
          src={video.videoUrl ?? ""}
        />

        <div className="pointer-events-none absolute top-2.5 left-2.5">
          <TileNode.Badge className="bg-foreground text-background">
            <span>{code}</span>
            <span className="opacity-45">·</span>
            <span>{DIRECTOR_VIDEO_RESOLUTION}</span>
          </TileNode.Badge>
        </div>

        <TileNode.Actions>
          <TileNode.RegenerateAction
            label={`Regenerate Director variation ${variationNumber}`}
            onClick={onRetry}
          />
          <TileNode.InspectAction
            label={`Inspect Director variation ${variationNumber}`}
            onClick={onInspect}
          />
        </TileNode.Actions>
      </TileNode.Media>

      <TileNode.Footer layout="column">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <TileNode.Title>{video.styleLabel}</TileNode.Title>
            <TileNode.Subtitle>
              Draft · {DIRECTOR_VIDEO_RESOLUTION} · {video.durationSeconds}s
            </TileNode.Subtitle>
          </div>

          {isDetailVisible && video.prompt && (
            <button
              className="nodrag nopan inline-flex h-6 shrink-0 items-center rounded-full bg-card px-2.5 font-dot text-[10px] tracking-wider text-foreground uppercase transition-colors hover:bg-accent"
              onClick={onInspect}
              title="View prompt"
              type="button"
            >
              Prompt
            </button>
          )}
        </div>

        {isDetailVisible && video.stageArchitecture && (
          <p className="mt-2 line-clamp-[12] text-[11px] leading-relaxed whitespace-pre-line text-muted-foreground">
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

  const { openLightbox, retryDirectorVideo } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const video = useAtomValue(getDirectorItemAtom(variationNumber))
  const runState = useAtomValue(selectDirectorRunTileState)

  const status = resolveDirectorTileStatus({
    isPrePlan: runState.status === "directing",
    runError: runState.runError,
    video,
  })
  const durationSeconds = video?.durationSeconds ?? runState.durationSeconds

  function handleInspect() {
    if (!video?.videoUrl) return
    openLightbox({
      aspectRatio: "16:9",
      caption: `${code} · ${video.styleLabel} · Draft ${DIRECTOR_VIDEO_RESOLUTION} · ${video.durationSeconds}s`,
      kind: "video",
      posterUrl: runState.posterUrl,
      prompt: video.prompt,
      src: video.videoUrl,
      title: `Director · ${defaultTitle}`,
    })
  }

  function handleRetry() {
    void retryDirectorVideo(variationNumber)
  }

  return (
    <TileNode.Root
      isDetailVisible={isDetailVisible}
      onDoubleClick={status === "ready" ? handleInspect : undefined}
    >
      {status === "ready" && video?.videoUrl ? (
        <DirectorTileReadyBody
          code={code}
          onInspect={handleInspect}
          onRetry={handleRetry}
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
