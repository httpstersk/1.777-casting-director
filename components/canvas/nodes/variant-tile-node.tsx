"use client"

import { Check } from "@phosphor-icons/react"
import { type NodeProps, Position } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { TileNode } from "@/components/canvas/tile/tile-node"
import {
  castingRunAtom,
  directCastModeAtom,
  getSheetStateEntryAtom,
  getVariantItemAtom,
  getVariantSelectedAtom,
  selfieImageAtom,
} from "@/lib/atoms"
import type { VariantTileNodeData } from "@/lib/canvas/build-graph"
import type {
  CharacterSheetStateEntry,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"
import { cn, padTwoDigits } from "@/lib/utils"

/** Which visual state a {@link VariantTileNode} is currently in. */
type VariantTileStatus = "directing" | "error" | "generating" | "idle" | "ready"

const selectCastingDirectingState = selectAtom(
  castingRunAtom,
  (run) =>
    run?.status === "directing"
      ? { isDirecting: true, startedAt: run.startedAt }
      : { isDirecting: false, startedAt: undefined },
  (a, b) => a.isDirecting === b.isDirecting && a.startedAt === b.startedAt
)

/**
 * Resolves a tile's visual state from the live casting run. Mirrors the
 * original branch order exactly: ready beats generating beats the shared
 * "directing" phase beats error, so a stale `variant.status` never flashes
 * over the live director state.
 */
function resolveVariantTileStatus(options: {
  isDirectCast: boolean
  isDirecting: boolean
  variant: FaceVariantResultItem | null
}): VariantTileStatus {
  const { isDirectCast, isDirecting, variant } = options
  // While "Skip casting" is on (live switch state, not tied to a run), every
  // tile renders idle and non-interactive — the real portrait grid never runs.
  if (isDirectCast) return "idle"
  if (variant?.status === "ready" && variant.imageUrl) return "ready"
  if (variant?.status === "generating") return "generating"
  if (isDirecting) return "directing"
  if (variant?.status === "error") return "error"
  return "idle"
}

/** Props for {@link VariantTilePlaceholder}. */
interface VariantTilePlaceholderProps {
  directingStartedAt: number | undefined
  onRetry: () => void
  paddedNumber: string
  status: VariantTileStatus
  variant: FaceVariantResultItem | null
}

/** Maps a non-ready status to the right {@link TileNode.Placeholder} props. */
function VariantTilePlaceholder({
  directingStartedAt,
  onRetry,
  paddedNumber,
  status,
  variant,
}: VariantTilePlaceholderProps) {
  const isDetailVisible = useCanvasDetailVisible()
  const selfieImage = useAtomValue(selfieImageAtom)

  switch (status) {
    // Unreachable: the caller only renders this component when `status !== "ready"`.
    case "ready":
      return null
    case "generating":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          backdropImageUrl={selfieImage}
          code={paddedNumber}
          isDetailVisible={isDetailVisible}
          mode="generating"
          startedAt={variant?.startedAt}
          subtitle={variant?.transformation}
          title={variant?.label}
        />
      )
    case "directing":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          backdropImageUrl={selfieImage}
          code={paddedNumber}
          isDetailVisible={isDetailVisible}
          mode="directing"
          startedAt={directingStartedAt}
          subtitle="Designing look…"
        />
      )
    case "error":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          code={paddedNumber}
          error={variant?.error}
          isDetailVisible={isDetailVisible}
          mode="error"
          onRetry={onRetry}
          title={variant?.label}
        />
      )
    case "idle":
      return (
        <TileNode.Placeholder
          aspectClassName="h-full"
          code={paddedNumber}
          isDetailVisible={isDetailVisible}
          mode="idle"
        />
      )
  }
}

/** Status-dot tone for a character sheet entry, or `null` while still idle. */
function sheetStatusTone(
  sheetEntry: CharacterSheetStateEntry | undefined
): "error" | "pending" | "ready" | null {
  if (!sheetEntry || sheetEntry.status === "idle") return null
  return sheetEntry.status
}

/** Props for {@link VariantTileReadyBody}. */
interface VariantTileReadyBodyProps {
  /** Hoisted out of `variant` so this component's props prove it is always defined. */
  imageUrl: string
  isSelected: boolean
  onInspect: () => void
  onRetry: () => void
  paddedNumber: string
  sheetEntry: CharacterSheetStateEntry | undefined
  variant: FaceVariantResultItem
}

/** Ready-state media + footer for a cast portrait. */
function VariantTileReadyBody({
  imageUrl,
  isSelected,
  onInspect,
  onRetry,
  paddedNumber,
  sheetEntry,
  variant,
}: VariantTileReadyBodyProps) {
  const tone = sheetStatusTone(sheetEntry)

  return (
    <>
      <TileNode.Media aspectClassName="aspect-[3/4]">
        <ProgressiveImage
          alt={variant.label}
          height={576}
          sizes="240px"
          src={imageUrl}
          width={432}
        />

        <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <TileNode.Badge
            className={
              isSelected
                ? "bg-foreground text-background"
                : "studio-flat-bar text-foreground"
            }
          >
            {isSelected && (
              <Check aria-hidden="true" className="size-3" weight="bold" />
            )}
            <span>{paddedNumber}</span>
          </TileNode.Badge>

          {tone && (
            <TileNode.StatusDot label={`Character sheet ${tone}`} tone={tone} />
          )}
        </div>

        <TileNode.Actions>
          <TileNode.RegenerateAction
            label={`Regenerate ${variant.label}`}
            onClick={onRetry}
          />
          <TileNode.InspectAction
            label={`Inspect ${variant.label}`}
            onClick={onInspect}
          />
        </TileNode.Actions>
      </TileNode.Media>

      <TileNode.Footer layout="column">
        <TileNode.Title>{variant.label}</TileNode.Title>
        <TileNode.Subtitle>{variant.wardrobe}</TileNode.Subtitle>
      </TileNode.Footer>
    </>
  )
}

/**
 * Step 02 · Single 3:4 portrait tile node (`01`–`10`) inside `group-casting`.
 *
 * Subscribes only to its own `variantNumber` atom slice so streaming completions
 * re-render only the finished tile.
 */
export const VariantTileNode = memo(function VariantTileNode({
  data,
}: NodeProps) {
  const { variantNumber } = data as VariantTileNodeData
  const paddedNumber = padTwoDigits(variantNumber)

  const { openLightbox, retryCastingVariant, toggleVariantSelection } =
    useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const variant = useAtomValue(getVariantItemAtom(variantNumber))
  const isSelected = useAtomValue(getVariantSelectedAtom(variantNumber))
  const sheetEntry = useAtomValue(getSheetStateEntryAtom(variantNumber))
  const isDirectCast = useAtomValue(directCastModeAtom)
  const { isDirecting, startedAt: directingStartedAt } = useAtomValue(
    selectCastingDirectingState
  )

  const status = resolveVariantTileStatus({
    isDirectCast,
    isDirecting,
    variant,
  })
  const isReady = status === "ready"

  function handleCardClick() {
    if (variant && isReady) {
      toggleVariantSelection(variant)
    }
  }

  function handleInspect() {
    if (variant && isReady && variant.imageUrl) {
      openLightbox({
        aspectRatio: "3:4",
        caption: `${variant.transformation} · ${variant.wardrobe}`,
        prompt: variant.prompt,
        src: variant.imageUrl,
        title: variant.label,
      })
    }
  }

  return (
    <TileNode.Root
      aria-label={
        !isDirectCast && variant
          ? `${variant.label}${isSelected ? " (Selected)" : ""}`
          : `Slot ${paddedNumber}`
      }
      aria-pressed={isReady ? isSelected : undefined}
      className={cn(
        "transition-transform duration-150",
        isReady && "nodrag nopan cursor-pointer active:scale-[0.985]",
        !isDirectCast && isSelected && "ring-2 ring-foreground"
      )}
      isDetailVisible={isDetailVisible}
      onClick={handleCardClick}
      onDoubleClick={handleInspect}
      onKeyDown={(event) => {
        if (!isReady) return
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          handleCardClick()
        }
      }}
      role={isReady ? "button" : undefined}
      tabIndex={isReady ? 0 : -1}
    >
      <TileNode.Handle
        position={Position.Right}
        style={{ opacity: isSelected ? 1 : 0, top: "50%" }}
        type="source"
      />

      {status === "ready" && variant?.imageUrl ? (
        <VariantTileReadyBody
          imageUrl={variant.imageUrl}
          isSelected={isSelected}
          onInspect={handleInspect}
          onRetry={() => void retryCastingVariant(variantNumber)}
          paddedNumber={paddedNumber}
          sheetEntry={sheetEntry}
          variant={variant}
        />
      ) : (
        <VariantTilePlaceholder
          directingStartedAt={directingStartedAt}
          onRetry={() => void retryCastingVariant(variantNumber)}
          paddedNumber={paddedNumber}
          status={status}
          variant={variant}
        />
      )}
    </TileNode.Root>
  )
})
