"use client"

import type { NodeProps } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { CanvasVideo } from "@/components/canvas/media/canvas-video"
import {
  ElapsedTimer,
  GeneratingPlaceholder,
} from "@/components/canvas/media/generating-placeholder"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  burstRunAtom,
  getBurstEnabledAtom,
  getBurstItemAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import type { BurstTileNodeData } from "@/lib/canvas/build-graph"
import { resolveTileStatus, type TileStatus } from "@/lib/canvas/tile-status"
import { SceneDigestIcon, UpscaleIcon } from "@/lib/icons"
import { BURST_FEATURE_MEDIA_WIDTH } from "@/lib/canvas/layout"
import {
  BURST_UPSCALE_RESOLUTION,
  BURST_VIDEO_DURATION_SECONDS,
  formatBurstVideoResolutionForModel,
  isSceneDigestBurst,
  SCENE_DIGEST_META_LABEL,
} from "@/lib/pipeline/constants"
import type { BurstVideoResultItem } from "@/lib/pipeline/types"
import {
  canUpscaleDraftAsset,
  getBurstPlaybackUrl,
  hasAssetUpscaleError,
  isAssetUpscaleReady,
  isAssetUpscaling,
  isBurstReady,
} from "@/lib/runs/asset-machine"
import { isRunPrePlan } from "@/lib/runs/run-machine"
import { cn, getCodeShimmerDelayMs } from "@/lib/utils"

/** Which visual state a {@link BurstTileNode} is currently in. */
type BurstTileStatus = TileStatus

const selectBurstPrePlanState = selectAtom(
  burstRunAtom,
  (run) =>
    isRunPrePlan(run)
      ? {
          isPrePlan: true,
          message: run?.message,
          requestedBurstIds: run?.inputs?.burstIds ?? null,
          startedAt: run?.startedAt,
        }
      : {
          isPrePlan: false,
          message: undefined,
          requestedBurstIds: null,
          startedAt: undefined,
        },
  (a, b) =>
    a.isPrePlan === b.isPrePlan &&
    a.message === b.message &&
    a.startedAt === b.startedAt &&
    a.requestedBurstIds === b.requestedBurstIds
)

/**
 * Resolves a tile's visual state. Mirrors the original branch order: ready
 * beats generating beats the shared pre-plan ("waiting"/"directing") phase
 * beats error.
 */
function resolveBurstTileStatus(options: {
  burst: BurstVideoResultItem | null
  isPrePlan: boolean
}): BurstTileStatus {
  const { burst, isPrePlan } = options
  return resolveTileStatus({
    asset: burst,
    isPrePlan,
    isReady: isBurstReady(burst),
  })
}

/** Props for {@link BurstTilePlaceholder}. */
interface BurstTilePlaceholderProps {
  burst: BurstVideoResultItem | null
  burstId: string
  defaultSubtitle: string
  defaultTitle: string
  onRetry: () => void
  prePlanMessage: string | undefined
  prePlanStartedAt: number | undefined
  status: BurstTileStatus
  title: string
}

/** Maps a non-ready status to the right {@link TileNode.Placeholder} props. */
function BurstTilePlaceholder({
  burst,
  burstId,
  defaultSubtitle,
  defaultTitle,
  onRetry,
  prePlanMessage,
  prePlanStartedAt,
  status,
  title,
}: BurstTilePlaceholderProps) {
  const sceneStillImage = useAtomValue(sceneStillImageAtom)

  switch (status) {
    // Unreachable: the caller only renders this component when `status !== "ready"`.
    case "ready":
      return null
    case "generating":
      return (
        <TileNode.Placeholder
          backdropImageUrl={sceneStillImage}
          code={burstId}
          mode="generating"
          startedAt={burst?.startedAt}
          subtitle={
            burst?.resolution
              ? `${defaultSubtitle} · ${formatBurstVideoResolutionForModel(burst.resolution, burst.videoModel)}`
              : defaultSubtitle
          }
          title={title}
        />
      )
    case "directing":
      return (
        <TileNode.Placeholder
          backdropImageUrl={sceneStillImage}
          code={burstId}
          mode="directing"
          startedAt={prePlanStartedAt}
          subtitle={prePlanMessage ?? defaultSubtitle}
          title={defaultTitle}
        />
      )
    case "error":
      return (
        <TileNode.Placeholder
          code={burstId}
          error={burst?.error}
          mode="error"
          onRetry={onRetry}
          title={title}
        />
      )
    case "idle":
      return (
        <TileNode.Placeholder
          code={burstId}
          mode="idle"
          subtitle={defaultSubtitle}
          title={defaultTitle}
        />
      )
  }
}

/** Props for {@link BurstTileReadyBody}. */
interface BurstTileReadyBodyProps {
  burst: BurstVideoResultItem
  burstId: string
  defaultSubtitle: string
  grammar: string
  onRetry: () => void
  onUpscale: () => void
  sceneStillImage: string | null
  title: string
}

/**
 * Ready-state video + footer for a burst monitor tile. When a burst was
 * generated in 480p draft mode, the 480p clip plays with an overlay button to
 * complete it at 1080p; once finished, the 1080p clip replaces it in place.
 */
function BurstTileReadyBody({
  burst,
  burstId,
  defaultSubtitle,
  grammar,
  onRetry,
  onUpscale,
  sceneStillImage,
  title,
}: BurstTileReadyBodyProps) {
  const isUpscaling = isAssetUpscaling(burst)
  const isUpscaled = isAssetUpscaleReady(burst)
  const hasUpscaleError = hasAssetUpscaleError(burst)
  const canUpscale = canUpscaleDraftAsset(burst)
  const playbackUrl = getBurstPlaybackUrl(burst) ?? ""
  const resolutionLabel = isUpscaled
    ? BURST_UPSCALE_RESOLUTION
    : burst.resolution
      ? formatBurstVideoResolutionForModel(burst.resolution, burst.videoModel)
      : null

  return (
    <>
      <TileNode.Media>
        <CanvasVideo posterUrl={sceneStillImage} src={playbackUrl} />

        <div className="pointer-events-none absolute top-2.5 left-2.5">
          <TileNode.Badge variant="solid">
            <span>{burstId}</span>
            <span className="opacity-45">·</span>
            <span>{grammar}</span>
            {burst.durationSeconds !== BURST_VIDEO_DURATION_SECONDS && (
              <>
                <span className="opacity-45">·</span>
                <span className="tabular-nums">{burst.durationSeconds}s</span>
              </>
            )}
            {isUpscaling ? (
              <>
                <span className="opacity-45">·</span>
                <Spinner
                  label={`Upscaling to ${BURST_UPSCALE_RESOLUTION}`}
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
        </div>

        {canUpscale && (
          <Button
            aria-label={`${hasUpscaleError ? "Retry upscaling" : "Upscale"} Burst ${burstId} to ${BURST_UPSCALE_RESOLUTION}`}
            className="canvas-detail nodrag nopan absolute bottom-2.5 left-2.5"
            onClick={(event) => {
              event.stopPropagation()
              onUpscale()
            }}
            size="xs"
            title={`${hasUpscaleError ? "Retry upscale" : "Upscale"} to ${BURST_UPSCALE_RESOLUTION}`}
            variant="raised"
          >
            <UpscaleIcon aria-hidden="true" />
            <span>
              {hasUpscaleError
                ? `Retry ${BURST_UPSCALE_RESOLUTION}`
                : `Upscale ${BURST_UPSCALE_RESOLUTION}`}
            </span>
          </Button>
        )}

        <TileNode.Actions>
          <TileNode.RegenerateAction
            label={`Regenerate Burst ${burstId}`}
            onClick={onRetry}
          />
        </TileNode.Actions>
      </TileNode.Media>

      <TileNode.Footer>
        <div className="min-w-0">
          <TileNode.Title>{title}</TileNode.Title>
          {isUpscaling ? (
            <TileNode.Subtitle>
              Rendering {BURST_UPSCALE_RESOLUTION} ·{" "}
              <ElapsedTimer startedAt={burst.upscaleStartedAt} />
            </TileNode.Subtitle>
          ) : hasUpscaleError ? (
            <p
              className="canvas-detail truncate text-xs text-destructive"
              role="alert"
              title={burst.upscaleError}
            >
              {BURST_UPSCALE_RESOLUTION} upscale failed:{" "}
              {burst.upscaleError ?? "Try again."}
            </p>
          ) : (
            <TileNode.Subtitle>{defaultSubtitle}</TileNode.Subtitle>
          )}
        </div>
      </TileNode.Footer>
    </>
  )
}

/** Props for {@link SceneDigestFeatureBody}. */
interface SceneDigestFeatureBodyProps {
  burst: BurstVideoResultItem | null
  burstId: string
  defaultSubtitle: string
  defaultTitle: string
  onRetry: () => void
  onUpscale: () => void
  prePlanMessage: string | undefined
  prePlanStartedAt: number | undefined
  sceneStillImage: string | null
  status: BurstTileStatus
}

/**
 * Horizontal feature layout for the 30-second Scene Digest: a wide monitor on
 * the left and a side panel with its identity and live facts on the right.
 */
function SceneDigestFeatureBody({
  burst,
  burstId,
  defaultSubtitle,
  defaultTitle,
  onRetry,
  onUpscale,
  prePlanMessage,
  prePlanStartedAt,
  sceneStillImage,
  status,
}: SceneDigestFeatureBodyProps) {
  const isUpscaling = isAssetUpscaling(burst)
  const isUpscaled = isAssetUpscaleReady(burst)
  const hasUpscaleError = hasAssetUpscaleError(burst)
  const canUpscale = canUpscaleDraftAsset(burst)
  const isBusy = status === "directing" || status === "generating"
  const resolutionLabel = isUpscaled
    ? BURST_UPSCALE_RESOLUTION
    : burst?.resolution
      ? formatBurstVideoResolutionForModel(burst.resolution, burst.videoModel)
      : null
  const title = burst?.title ?? defaultTitle

  return (
    <>
      <div
        className="flex h-full shrink-0 flex-col"
        style={{ width: BURST_FEATURE_MEDIA_WIDTH }}
      >
        <TileNode.Media>
          {status === "ready" && burst?.videoUrl ? (
            <>
              <CanvasVideo
                posterUrl={sceneStillImage}
                src={getBurstPlaybackUrl(burst) ?? ""}
              />
              {canUpscale && (
                <Button
                  aria-label={`${hasUpscaleError ? "Retry upscaling" : "Upscale"} Burst ${burstId} to ${BURST_UPSCALE_RESOLUTION}`}
                  className="canvas-detail nodrag nopan absolute bottom-2.5 left-2.5"
                  onClick={(event) => {
                    event.stopPropagation()
                    onUpscale()
                  }}
                  size="xs"
                  variant="raised"
                >
                  <UpscaleIcon aria-hidden="true" />
                  <span>
                    {hasUpscaleError
                      ? `Retry ${BURST_UPSCALE_RESOLUTION}`
                      : `Upscale ${BURST_UPSCALE_RESOLUTION}`}
                  </span>
                </Button>
              )}
              <TileNode.Actions>
                <TileNode.RegenerateAction
                  label={`Regenerate Burst ${burstId}`}
                  onClick={onRetry}
                />
              </TileNode.Actions>
            </>
          ) : (
            <GeneratingPlaceholder
              aspectClassName="h-full"
              backdropImageUrl={sceneStillImage}
              code={burstId}
              error={burst?.error}
              mode={status === "ready" ? "idle" : status}
              onRetry={onRetry}
              startedAt={
                status === "directing" ? prePlanStartedAt : burst?.startedAt
              }
              title={title}
            />
          )}
        </TileNode.Media>
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 bg-card p-4">
        <div className="min-w-0 space-y-3">
          <Badge variant="solid">
            <SceneDigestIcon aria-hidden="true" />
            <span>{burstId}</span>
            <span className="opacity-45">·</span>
            <span>Scene Digest</span>
          </Badge>
          <div className="min-w-0 space-y-1">
            <TileNode.Title className="text-sm">{title}</TileNode.Title>
            <p className="canvas-detail text-xs text-muted-foreground">
              {defaultSubtitle}
            </p>
          </div>
        </div>

        <dl className="canvas-detail space-y-1.5 text-xs">
          <div className="flex justify-between gap-2">
            <dt className="shrink-0 text-muted-foreground">Length</dt>
            <dd className="tabular-nums">{SCENE_DIGEST_META_LABEL}</dd>
          </div>
          {resolutionLabel && (
            <div className="flex justify-between gap-2">
              <dt className="shrink-0 text-muted-foreground">Resolution</dt>
              <dd className="tabular-nums">{resolutionLabel}</dd>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <dt className="shrink-0 text-muted-foreground">Status</dt>
            <dd
              className={cn(
                "min-w-0 truncate",
                (isBusy || isUpscaling) && "text-shimmer"
              )}
              role={hasUpscaleError ? "alert" : undefined}
              title={
                hasUpscaleError
                  ? burst?.upscaleError
                  : status === "directing"
                    ? prePlanMessage
                    : undefined
              }
            >
              {isUpscaling ? (
                <>
                  Upscaling · <ElapsedTimer startedAt={burst?.upscaleStartedAt} />
                </>
              ) : hasUpscaleError ? (
                `${BURST_UPSCALE_RESOLUTION} upscale failed`
              ) : status === "directing" ? (
                (prePlanMessage ?? "Directing")
              ) : status === "generating" ? (
                <>
                  Rendering · <ElapsedTimer startedAt={burst?.startedAt} />
                </>
              ) : status === "error" ? (
                "Failed"
              ) : status === "ready" ? (
                "Ready"
              ) : (
                "Not shot"
              )}
            </dd>
          </div>
        </dl>
      </div>
    </>
  )
}

/**
 * Step 08 · Single 16:9 5-second burst monitor tile node (`A` through `F`)
 * inside `group-bursts`.
 *
 * Subscribes only to its own `burstId` atom slice so streaming video completions
 * re-render only the finished monitor tile.
 */
export const BurstTileNode = memo(function BurstTileNode({ data }: NodeProps) {
  const { burstId, defaultGrammar, defaultSubtitle, defaultTitle } =
    data as BurstTileNodeData

  const { retryBurstVideo, upscaleBurstVideo } = useCanvasActions()

  const isEnabled = useAtomValue(getBurstEnabledAtom(burstId))
  const burst = useAtomValue(getBurstItemAtom(burstId))
  const {
    isPrePlan,
    message: prePlanMessage,
    requestedBurstIds,
    startedAt: prePlanStartedAt,
  } = useAtomValue(selectBurstPrePlanState)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)

  const isPrePlanForTile =
    isPrePlan &&
    (requestedBurstIds ? requestedBurstIds.includes(burstId) : isEnabled)
  const status = resolveBurstTileStatus({ burst, isPrePlan: isPrePlanForTile })
  const isGenerating =
    status === "directing" ||
    status === "generating" ||
    (status === "ready" && isAssetUpscaling(burst))
  const isDimmed = !isEnabled && !isGenerating
  const grammar = burst?.grammar ?? defaultGrammar
  const title = burst?.title ?? defaultTitle

  return (
    <TileNode.Root
      className={cn(
        "transition-opacity duration-150",
        isSceneDigestBurst(burstId) && "flex-row",
        isDimmed && "opacity-45"
      )}
      isGenerating={isGenerating}
      shimmerDelayMs={getCodeShimmerDelayMs(burstId)}
    >
      {isSceneDigestBurst(burstId) ? (
        <SceneDigestFeatureBody
          burst={burst}
          burstId={burstId}
          defaultSubtitle={defaultSubtitle}
          defaultTitle={defaultTitle}
          onRetry={() => void retryBurstVideo(burstId)}
          onUpscale={() => void upscaleBurstVideo(burstId)}
          prePlanMessage={prePlanMessage}
          prePlanStartedAt={prePlanStartedAt}
          sceneStillImage={sceneStillImage}
          status={status}
        />
      ) : status === "ready" && burst?.videoUrl ? (
        <BurstTileReadyBody
          burst={burst}
          burstId={burstId}
          defaultSubtitle={defaultSubtitle}
          grammar={grammar}
          onRetry={() => void retryBurstVideo(burstId)}
          onUpscale={() => void upscaleBurstVideo(burstId)}
          sceneStillImage={sceneStillImage}
          title={title}
        />
      ) : (
        <BurstTilePlaceholder
          burst={burst}
          burstId={burstId}
          defaultSubtitle={defaultSubtitle}
          defaultTitle={defaultTitle}
          onRetry={() => void retryBurstVideo(burstId)}
          prePlanMessage={prePlanMessage}
          prePlanStartedAt={prePlanStartedAt}
          status={status}
          title={title}
        />
      )}
    </TileNode.Root>
  )
})
