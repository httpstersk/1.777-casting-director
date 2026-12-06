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
import {
  burstRunAtom,
  getBurstEnabledAtom,
  getBurstItemAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import type { BurstTileNodeData } from "@/lib/canvas/build-graph"
import { resolveTileStatus, type TileStatus } from "@/lib/canvas/tile-status"
import { formatBurstVideoResolution } from "@/lib/pipeline/constants"
import type { BurstVideoResultItem } from "@/lib/pipeline/types"
import { isBurstReady } from "@/lib/runs/asset-machine"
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
              ? `${defaultSubtitle} · ${formatBurstVideoResolution(burst.resolution)}`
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
  sceneStillImage: string | null
  title: string
}

/** Ready-state video + footer for a burst monitor tile. */
function BurstTileReadyBody({
  burst,
  burstId,
  defaultSubtitle,
  grammar,
  onRetry,
  sceneStillImage,
  title,
}: BurstTileReadyBodyProps) {
  const resolutionLabel = burst.resolution
    ? formatBurstVideoResolution(burst.resolution)
    : null

  return (
    <>
      <TileNode.Media>
        <CanvasVideo posterUrl={sceneStillImage} src={burst.videoUrl ?? ""} />

        <div className="pointer-events-none absolute top-2.5 left-2.5">
          <TileNode.Badge variant="solid">
            <span>{burstId}</span>
            <span className="opacity-45">·</span>
            <span>{grammar}</span>
            {resolutionLabel && (
              <>
                <span className="opacity-45">·</span>
                <span className="tabular-nums">{resolutionLabel}</span>
              </>
            )}
          </TileNode.Badge>
        </div>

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
          <TileNode.Subtitle>{defaultSubtitle}</TileNode.Subtitle>
        </div>
      </TileNode.Footer>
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

  const { retryBurstVideo } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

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
  const isGenerating = status === "directing" || status === "generating"
  const isDimmed = !isEnabled && !isGenerating
  const grammar = burst?.grammar ?? defaultGrammar
  const title = burst?.title ?? defaultTitle

  return (
    <TileNode.Root
      className={cn(
        "transition-opacity duration-150",
        isDimmed && "opacity-45"
      )}
      isDetailVisible={isDetailVisible}
      isGenerating={isGenerating}
      shimmerDelayMs={getCodeShimmerDelayMs(burstId)}
    >
      {status === "ready" && burst?.videoUrl ? (
        <BurstTileReadyBody
          burst={burst}
          burstId={burstId}
          defaultSubtitle={defaultSubtitle}
          grammar={grammar}
          onRetry={() => void retryBurstVideo(burstId)}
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
