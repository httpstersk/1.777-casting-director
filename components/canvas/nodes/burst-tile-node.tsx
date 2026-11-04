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
  getBurstItemAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import type { BurstTileNodeData } from "@/lib/canvas/build-graph"
import type { BurstVideoResultItem } from "@/lib/pipeline/types"

/** Which visual state a {@link BurstTileNode} is currently in. */
type BurstTileStatus = "directing" | "error" | "generating" | "idle" | "ready"

const selectBurstPrePlanState = selectAtom(
  burstRunAtom,
  (run) =>
    run?.status === "waiting" || run?.status === "directing"
      ? {
          isPrePlan: true,
          message: run.message,
          startedAt: run.startedAt,
        }
      : { isPrePlan: false, message: undefined, startedAt: undefined },
  (a, b) =>
    a.isPrePlan === b.isPrePlan &&
    a.message === b.message &&
    a.startedAt === b.startedAt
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
  if (burst?.status === "ready" && burst.videoUrl) return "ready"
  if (burst?.status === "generating") return "generating"
  if (isPrePlan) return "directing"
  if (burst?.status === "error") return "error"
  return "idle"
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
  const isDetailVisible = useCanvasDetailVisible()
  const sceneStillImage = useAtomValue(sceneStillImageAtom)

  switch (status) {
    // Unreachable: the caller only renders this component when `status !== "ready"`.
    case "ready":
      return null
    case "generating":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          backdropImageUrl={sceneStillImage}
          code={burstId}
          isDetailVisible={isDetailVisible}
          mode="generating"
          startedAt={burst?.startedAt}
          subtitle={defaultSubtitle}
          title={title}
        />
      )
    case "directing":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          backdropImageUrl={sceneStillImage}
          code={burstId}
          isDetailVisible={isDetailVisible}
          mode="directing"
          startedAt={prePlanStartedAt}
          subtitle={prePlanMessage ?? defaultSubtitle}
          title={defaultTitle}
        />
      )
    case "error":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          code={burstId}
          error={burst?.error}
          isDetailVisible={isDetailVisible}
          mode="error"
          onRetry={onRetry}
          title={title}
        />
      )
    case "idle":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          code={burstId}
          isDetailVisible={isDetailVisible}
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
  onInspect: () => void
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
  onInspect,
  onRetry,
  sceneStillImage,
  title,
}: BurstTileReadyBodyProps) {
  const isDetailVisible = useCanvasDetailVisible()

  return (
    <>
      <TileNode.Media>
        <CanvasVideo posterUrl={sceneStillImage} src={burst.videoUrl ?? ""} />

        <div className="pointer-events-none absolute top-2.5 left-2.5">
          <TileNode.Badge className="bg-foreground text-background">
            <span>{burstId}</span>
            <span className="opacity-45">·</span>
            <span>{grammar}</span>
          </TileNode.Badge>
        </div>

        <TileNode.Actions>
          <TileNode.RegenerateAction
            label={`Regenerate Burst ${burstId}`}
            onClick={onRetry}
          />
          <TileNode.InspectAction
            label={`Inspect Burst ${burstId}`}
            onClick={onInspect}
          />
        </TileNode.Actions>
      </TileNode.Media>

      <TileNode.Footer>
        <div className="min-w-0">
          <TileNode.Title>{title}</TileNode.Title>
          <TileNode.Subtitle>{defaultSubtitle}</TileNode.Subtitle>
        </div>

        {isDetailVisible && burst.prompt && (
          <button
            className="nodrag nopan inline-flex h-6 shrink-0 items-center rounded-full bg-card px-2.5 font-dot text-[10px] tracking-wider text-foreground uppercase transition-colors hover:bg-accent"
            onClick={onInspect}
            title="View prompt"
            type="button"
          >
            Prompt
          </button>
        )}
      </TileNode.Footer>
    </>
  )
}

/**
 * Step 06 · Single 16:9 5-second burst monitor tile node (`A` through `F`)
 * inside `group-bursts`.
 *
 * Subscribes only to its own `burstId` atom slice so streaming video completions
 * re-render only the finished monitor tile.
 */
export const BurstTileNode = memo(function BurstTileNode({ data }: NodeProps) {
  const { burstId, defaultGrammar, defaultSubtitle, defaultTitle } =
    data as BurstTileNodeData

  const { openLightbox, retryBurstVideo } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const burst = useAtomValue(getBurstItemAtom(burstId))
  const {
    isPrePlan,
    message: prePlanMessage,
    startedAt: prePlanStartedAt,
  } = useAtomValue(selectBurstPrePlanState)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)

  const status = resolveBurstTileStatus({ burst, isPrePlan })
  const grammar = burst?.grammar ?? defaultGrammar
  const title = burst?.title ?? defaultTitle

  function handleInspect() {
    if (!burst?.videoUrl) return
    openLightbox({
      aspectRatio: "16:9",
      caption: `${burstId} · ${grammar}`,
      kind: "video",
      posterUrl: sceneStillImage,
      prompt: burst.prompt,
      src: burst.videoUrl,
      title,
    })
  }

  return (
    <TileNode.Root
      isDetailVisible={isDetailVisible}
      onDoubleClick={status === "ready" ? handleInspect : undefined}
    >
      {status === "ready" && burst?.videoUrl ? (
        <BurstTileReadyBody
          burst={burst}
          burstId={burstId}
          defaultSubtitle={defaultSubtitle}
          grammar={grammar}
          onInspect={handleInspect}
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
