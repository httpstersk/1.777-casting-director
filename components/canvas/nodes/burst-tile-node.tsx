"use client"

import { ArrowCounterClockwise, ArrowsOutSimple } from "@phosphor-icons/react"
import type { NodeProps } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { CanvasVideo } from "@/components/canvas/media/canvas-video"
import { GeneratingPlaceholder } from "@/components/canvas/media/generating-placeholder"
import {
  burstRunAtom,
  getBurstItemAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import type { BurstTileNodeData } from "@/lib/canvas/build-graph"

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
 * Step 05 · Single 16:9 5-second burst monitor tile node (`A` through `F`)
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

  const isReady = Boolean(burst?.status === "ready" && burst.videoUrl)
  const isGenerating = burst?.status === "generating"
  const isError = burst?.status === "error"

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
    <div
      className="studio-tile group relative flex h-full w-full flex-col overflow-hidden text-left"
      onDoubleClick={isReady ? handleInspect : undefined}
    >
      {isReady && burst?.videoUrl ? (
        <>
          {/* 16:9 Video Area */}
          <div className="relative aspect-video w-full overflow-hidden">
            <CanvasVideo posterUrl={sceneStillImage} src={burst.videoUrl} />

            <div className="pointer-events-none absolute top-2.5 left-2.5">
              <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-foreground px-2.5 font-dot text-[11px] tracking-wider text-background uppercase">
                <span>{burstId}</span>
                <span className="opacity-45">·</span>
                <span>{grammar}</span>
              </span>
            </div>

            {isDetailVisible && (
              <div className="nodrag nopan absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                <button
                  aria-label={`Regenerate Burst ${burstId}`}
                  className="studio-flat-bar inline-flex size-7 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
                  onClick={(event) => {
                    event.stopPropagation()
                    void retryBurstVideo(burstId)
                  }}
                  title="Regenerate clip"
                  type="button"
                >
                  <ArrowCounterClockwise
                    aria-hidden="true"
                    className="size-3.5"
                  />
                </button>
                <button
                  aria-label={`Inspect Burst ${burstId}`}
                  className="inline-flex size-7 items-center justify-center rounded-full bg-foreground text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.95]"
                  onClick={(event) => {
                    event.stopPropagation()
                    handleInspect()
                  }}
                  title="Expand"
                  type="button"
                >
                  <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Minimal Monitor Footer */}
          <div className="flex flex-1 items-center justify-between gap-2 px-3.5 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold tracking-[-0.02em] text-foreground">
                {title}
              </p>
              {isDetailVisible && (
                <p className="truncate text-[11px] text-muted-foreground">
                  {defaultSubtitle}
                </p>
              )}
            </div>

            {isDetailVisible && burst?.prompt && (
              <button
                className="nodrag nopan inline-flex h-6 shrink-0 items-center rounded-full bg-card px-2.5 font-dot text-[10px] tracking-wider text-foreground uppercase transition-colors hover:bg-accent"
                onClick={handleInspect}
                title="View prompt"
                type="button"
              >
                Prompt
              </button>
            )}
          </div>
        </>
      ) : isGenerating && burst ? (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          backdropImageUrl={sceneStillImage}
          code={burstId}
          isDetailVisible={isDetailVisible}
          mode="generating"
          startedAt={burst.startedAt}
          subtitle={defaultSubtitle}
          title={title}
        />
      ) : isPrePlan ? (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          backdropImageUrl={sceneStillImage}
          code={burstId}
          isDetailVisible={isDetailVisible}
          mode="directing"
          startedAt={prePlanStartedAt}
          subtitle={prePlanMessage ?? defaultSubtitle}
          title={defaultTitle}
        />
      ) : isError && burst ? (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          code={burstId}
          error={burst.error}
          isDetailVisible={isDetailVisible}
          mode="error"
          onRetry={() => void retryBurstVideo(burstId)}
          title={title}
        />
      ) : (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          code={burstId}
          isDetailVisible={isDetailVisible}
          mode="idle"
          subtitle={defaultSubtitle}
          title={defaultTitle}
        />
      )}
    </div>
  )
})
