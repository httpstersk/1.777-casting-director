"use client"

import {
  ArrowCounterClockwise,
  ArrowsOutSimple,
  Code,
} from "@phosphor-icons/react"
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
 * Step 05 · Single 16:9 5-second Seedance 2.5 Draft burst monitor tile node
 * (`Burst A` through `Burst F`) inside `group-bursts`.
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
      caption: `Burst ${burstId} · ${grammar} · 5s Seedance 2.5 Draft`,
      kind: "video",
      posterUrl: sceneStillImage,
      prompt: burst.prompt,
      src: burst.videoUrl,
      title,
    })
  }

  return (
    <div className="group relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-border bg-card text-left">
      {/* 16:9 Video / Placeholder Area */}
      <div className="relative aspect-video w-full overflow-hidden">
        {isReady && burst?.videoUrl ? (
          <>
            <CanvasVideo posterUrl={sceneStillImage} src={burst.videoUrl} />

            <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
              <span className="inline-flex h-6 items-center rounded-sm bg-black/80 px-1.5 font-mono text-[10px] font-medium text-white tabular-nums backdrop-blur-xs">
                BURST {burstId}
              </span>
              <span className="inline-flex h-6 items-center rounded-sm bg-black/70 px-1.5 font-mono text-[10px] text-white/90 backdrop-blur-xs">
                {grammar}
              </span>
            </div>

            {isDetailVisible && (
              <div className="nodrag nopan absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                <button
                  aria-label={`Regenerate Burst ${burstId}`}
                  className="inline-flex size-7 items-center justify-center rounded-md border border-white/15 bg-black/75 text-white backdrop-blur-xs transition-transform hover:bg-black active:scale-[0.96]"
                  onClick={(event) => {
                    event.stopPropagation()
                    void retryBurstVideo(burstId)
                  }}
                  title="Regenerate 5s burst clip"
                  type="button"
                >
                  <ArrowCounterClockwise
                    aria-hidden="true"
                    className="size-3.5"
                  />
                </button>
                <button
                  aria-label={`Inspect Burst ${burstId} in lightbox`}
                  className="inline-flex size-7 items-center justify-center rounded-md border border-white/15 bg-black/75 text-white backdrop-blur-xs transition-transform hover:bg-black active:scale-[0.96]"
                  onClick={(event) => {
                    event.stopPropagation()
                    handleInspect()
                  }}
                  title="Expand monitor & prompt"
                  type="button"
                >
                  <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            )}
          </>
        ) : isGenerating && burst ? (
          <GeneratingPlaceholder
            aspectClassName="aspect-video"
            backdropImageUrl={sceneStillImage}
            code={`BURST ${burstId}`}
            isDetailVisible={isDetailVisible}
            mode="generating"
            modelBadge="Seedance 2.5 · 5s"
            startedAt={burst.startedAt}
            subtitle={defaultSubtitle}
            title={title}
          />
        ) : isPrePlan ? (
          <GeneratingPlaceholder
            aspectClassName="aspect-video"
            backdropImageUrl={sceneStillImage}
            code={`BURST ${burstId}`}
            isDetailVisible={isDetailVisible}
            mode="directing"
            modelBadge="Burst Director"
            startedAt={prePlanStartedAt}
            subtitle={prePlanMessage ?? defaultSubtitle}
            title={defaultTitle}
          />
        ) : isError && burst ? (
          <GeneratingPlaceholder
            aspectClassName="aspect-video"
            code={`BURST ${burstId}`}
            error={burst.error}
            isDetailVisible={isDetailVisible}
            mode="error"
            onRetry={() => void retryBurstVideo(burstId)}
            title={title}
          />
        ) : (
          <GeneratingPlaceholder
            aspectClassName="aspect-video"
            code={`BURST ${burstId}`}
            isDetailVisible={isDetailVisible}
            mode="idle"
            subtitle={defaultSubtitle}
            title={defaultTitle}
          />
        )}
      </div>

      {/* Monitor Footer Bar */}
      <div className="flex flex-1 items-center justify-between gap-2 border-t border-border/70 px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-foreground">
            {title}
          </p>
          {isDetailVisible && (
            <p className="truncate font-mono text-[10px] text-muted-foreground">
              {defaultSubtitle}
            </p>
          )}
        </div>

        {isDetailVisible && burst?.prompt && (
          <button
            className="nodrag nopan inline-flex h-6 shrink-0 items-center gap-1 rounded-sm border border-border bg-secondary/60 px-2 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            onClick={handleInspect}
            title="View full Seedance prompt"
            type="button"
          >
            <Code aria-hidden="true" className="size-3" />
            <span>Prompt</span>
          </button>
        )}
      </div>
    </div>
  )
})
