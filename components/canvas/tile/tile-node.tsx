"use client"

import { ArrowCounterClockwise, ArrowsOutSimple } from "@phosphor-icons/react"
import { Handle, Position } from "@xyflow/react"
import {
  type ComponentPropsWithoutRef,
  createContext,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  useContext,
} from "react"

import {
  GeneratingPlaceholder,
  type GeneratingPlaceholderProps,
} from "@/components/canvas/media/generating-placeholder"
import { cn } from "@/lib/utils"

/** Shared render state passed from {@link TileNodeRoot} to its parts via context. */
export interface TileNodeContextValue {
  /** Whether fine metadata (subtitles, hover actions) should render at the current zoom level. */
  isDetailVisible: boolean
}

const TileNodeContext = createContext<TileNodeContextValue | null>(null)

/** Reads the nearest {@link TileNodeRoot}'s render state. Throws outside a `TileNode.Root`. */
function useTileNodeContext(): TileNodeContextValue {
  const context = useContext(TileNodeContext)
  if (!context) {
    throw new Error("TileNode parts must be rendered within <TileNode.Root>.")
  }
  return context
}

/** Props for {@link TileNodeActionButton}. */
export interface TileNodeActionButtonProps extends Omit<
  ComponentPropsWithoutRef<"button">,
  "onClick" | "type"
> {
  /** Click handler; the button already stops event propagation to the tile beneath it. */
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
  /** `"solid"` (filled, high-emphasis) or `"flat"` (bordered, default). */
  variant?: "flat" | "solid"
}

/**
 * Small circular icon button for the hover-revealed action tray, e.g. regenerate,
 * inspect, remove, or replace. Stops click propagation so the tile beneath it does
 * not also handle the click (most tiles toggle selection or open the lightbox).
 */
function TileNodeActionButton({
  className,
  onClick,
  variant = "flat",
  ...props
}: TileNodeActionButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-full transition-[background-color,opacity,transform] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.95] disabled:opacity-50",
        variant === "solid"
          ? "bg-foreground text-background hover:opacity-85"
          : "studio-flat-bar text-foreground hover:bg-secondary",
        className
      )}
      onClick={(event) => {
        event.stopPropagation()
        onClick(event)
      }}
      type="button"
      {...props}
    />
  )
}

/** Props for {@link TileNodeActions}. */
export interface TileNodeActionsProps {
  children: ReactNode
}

/**
 * Hover-revealed action tray anchored to the tile's top-right corner. Renders
 * nothing when the canvas is zoomed out past the detail threshold, replacing
 * the `{isDetailVisible && (...)}` conditional every tile previously repeated.
 */
function TileNodeActions({ children }: TileNodeActionsProps) {
  const { isDetailVisible } = useTileNodeContext()
  if (!isDetailVisible) return null

  return (
    <div className="nodrag nopan absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
      {children}
    </div>
  )
}

/** Props for {@link TileNodeBadge}. */
export interface TileNodeBadgeProps {
  children: ReactNode
  className?: string
}

/** Top-left pill badge (slot number, `@Image` reference tag, or burst ID). */
function TileNodeBadge({ children, className }: TileNodeBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-2.5 font-dot text-[11px] tracking-wider uppercase tabular-nums",
        className
      )}
    >
      {children}
    </span>
  )
}

/** Props for {@link TileNodeFooter}. */
export interface TileNodeFooterProps {
  children: ReactNode
  /** `"row"` (title + trailing meta, the default) or `"column"` (stacked title/subtitle). */
  layout?: "column" | "row"
}

/** Caption bar below the tile's media area. */
function TileNodeFooter({ children, layout = "row" }: TileNodeFooterProps) {
  return (
    <div
      className={cn(
        "flex flex-1 px-3.5 py-2",
        layout === "row"
          ? "items-center justify-between gap-2"
          : "flex-col justify-center"
      )}
    >
      {children}
    </div>
  )
}

/** Props for {@link TileNodeHandle}. */
export interface TileNodeHandleProps {
  position: Position
  /** Forwarded to `@xyflow/react`'s `Handle`. */
  style?: CSSProperties
  type: "source" | "target"
}

/** Thin wrapper over `@xyflow/react`'s `Handle` with this app's fixed `isConnectable={false}`. */
function TileNodeHandle({ position, style, type }: TileNodeHandleProps) {
  return (
    <Handle
      isConnectable={false}
      position={position}
      style={style}
      type={type}
    />
  )
}

/** Props for {@link TileNodeInspectAction}. */
export interface TileNodeInspectActionProps {
  /** Accessible label, e.g. `"Inspect Portrait 01"`. */
  label: string
  onClick: () => void
}

/** Preset {@link TileNodeActionButton} that expands the tile into the full-resolution lightbox. */
function TileNodeInspectAction({ label, onClick }: TileNodeInspectActionProps) {
  return (
    <TileNodeActionButton
      aria-label={label}
      onClick={onClick}
      title="Expand"
      variant="solid"
    >
      <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
    </TileNodeActionButton>
  )
}

/** Props for {@link TileNodeMedia}. */
export interface TileNodeMediaProps {
  /** Aspect-ratio utility class, e.g. `"aspect-video"` or `"aspect-[3/4]"`. */
  aspectClassName?: string
  children: ReactNode
}

/** Aspect-ratio-constrained media area hosting an image, video, or placeholder. */
function TileNodeMedia({
  aspectClassName = "aspect-video",
  children,
}: TileNodeMediaProps) {
  return (
    <div
      className={cn(
        "relative w-full shrink-0 overflow-hidden",
        aspectClassName
      )}
    >
      {children}
    </div>
  )
}

/** Props for {@link TileNodePlaceholder}. */
export interface TileNodePlaceholderProps extends Omit<
  GeneratingPlaceholderProps,
  "aspectClassName" | "isDetailVisible"
> {
  /** Aspect-ratio class of the finished media this placeholder stands in for. Defaults to `"aspect-video"`. */
  aspectClassName?: string
  /** Secondary footer line, shown under the title like the finished tile's subtitle. */
  subtitle?: string
}

/**
 * Idle, loading, or error stand-in for a tile's media. Renders the same
 * {@link TileNodeMedia} frame and {@link TileNodeFooter} caption bar as the
 * finished tile, so the tile keeps its exact layout when the real image or
 * video replaces it.
 */
function TileNodePlaceholder({
  aspectClassName,
  subtitle,
  title,
  ...placeholderProps
}: TileNodePlaceholderProps) {
  const { isDetailVisible } = useTileNodeContext()

  return (
    <>
      <TileNodeMedia aspectClassName={aspectClassName}>
        <GeneratingPlaceholder
          {...placeholderProps}
          aspectClassName="h-full"
          isDetailVisible={isDetailVisible}
          title={title}
        />
      </TileNodeMedia>

      <TileNodeFooter layout="column">
        {title && <TileNodeTitle>{title}</TileNodeTitle>}
        {subtitle && <TileNodeSubtitle>{subtitle}</TileNodeSubtitle>}
      </TileNodeFooter>
    </>
  )
}

/** Props for {@link TileNodeRegenerateAction}. */
export interface TileNodeRegenerateActionProps {
  /** Accessible label, e.g. `"Regenerate Portrait 01"`. */
  label: string
  onClick: () => void
}

/** Preset {@link TileNodeActionButton} that re-runs generation for this tile's asset. */
function TileNodeRegenerateAction({
  label,
  onClick,
}: TileNodeRegenerateActionProps) {
  return (
    <TileNodeActionButton
      aria-label={label}
      onClick={onClick}
      title="Regenerate"
    >
      <ArrowCounterClockwise aria-hidden="true" className="size-3.5" />
    </TileNodeActionButton>
  )
}

/** Props for {@link TileNodeRoot}. */
export interface TileNodeRootProps extends ComponentPropsWithoutRef<"div"> {
  /** Whether fine metadata and hover actions should render at the current zoom level. */
  isDetailVisible: boolean
}

/**
 * Outer tile container shared by every canvas tile node. Establishes the
 * {@link TileNodeContext} consumed by `Actions` and `Subtitle`, and carries the
 * app's `studio-tile` chrome; all interactive behavior (click, keyboard, role)
 * is passed through as standard `<div>` props since it differs per tile.
 */
function TileNodeRoot({
  children,
  className,
  isDetailVisible,
  ...props
}: TileNodeRootProps) {
  return (
    <TileNodeContext.Provider value={{ isDetailVisible }}>
      <div
        className={cn(
          "studio-tile group relative flex h-full w-full flex-col overflow-hidden text-left",
          className
        )}
        {...props}
      >
        {children}
      </div>
    </TileNodeContext.Provider>
  )
}

/** Props for {@link TileNodeStatusDot}. */
export interface TileNodeStatusDotProps {
  /** Accessible text describing the status, visually hidden. */
  label: string
  tone: "error" | "pending" | "ready"
}

/** Small colored status dot (e.g. character-sheet progress) with a visually hidden label. */
function TileNodeStatusDot({ label, tone }: TileNodeStatusDotProps) {
  return (
    <span className="studio-flat-bar inline-flex size-6 items-center justify-center rounded-full">
      <span
        className={cn(
          "size-2 rounded-full",
          tone === "ready" && "bg-foreground",
          tone === "error" && "bg-destructive",
          tone === "pending" && "animate-pulse bg-signal"
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** Props for {@link TileNodeSubtitle}. */
export interface TileNodeSubtitleProps {
  children: ReactNode
}

/** Secondary footer line; hidden when `isDetailVisible` is false. */
function TileNodeSubtitle({ children }: TileNodeSubtitleProps) {
  const { isDetailVisible } = useTileNodeContext()
  if (!isDetailVisible) return null
  return (
    <p className="truncate text-[11px] text-muted-foreground">{children}</p>
  )
}

/** Props for {@link TileNodeTitle}. */
export interface TileNodeTitleProps {
  children: ReactNode
}

/** Primary footer line (the tile's label). */
function TileNodeTitle({ children }: TileNodeTitleProps) {
  return (
    <p className="truncate text-xs font-bold tracking-[-0.02em] text-foreground">
      {children}
    </p>
  )
}

/**
 * Compound component for canvas tile nodes (portraits, character sheets, burst
 * monitors, prop sheets, frame selects). Every part reads shared render state
 * (`isDetailVisible`) from {@link TileNodeRoot}'s context instead of each tile
 * re-deriving and re-threading it.
 *
 * @example
 * ```tsx
 * <TileNode.Root isDetailVisible={isDetailVisible} onDoubleClick={handleInspect}>
 *   <TileNode.Media aspectClassName="aspect-[3/4]">
 *     <ProgressiveImage ... />
 *     <TileNode.Badge className="bg-foreground text-background">01</TileNode.Badge>
 *     <TileNode.Actions>
 *       <TileNode.RegenerateAction label="Regenerate Portrait 01" onClick={retry} />
 *       <TileNode.InspectAction label="Inspect Portrait 01" onClick={inspect} />
 *     </TileNode.Actions>
 *   </TileNode.Media>
 *   <TileNode.Footer>
 *     <TileNode.Title>Portrait 01</TileNode.Title>
 *   </TileNode.Footer>
 * </TileNode.Root>
 * ```
 */
export const TileNode = {
  ActionButton: TileNodeActionButton,
  Actions: TileNodeActions,
  Badge: TileNodeBadge,
  Footer: TileNodeFooter,
  Handle: TileNodeHandle,
  InspectAction: TileNodeInspectAction,
  Media: TileNodeMedia,
  Placeholder: TileNodePlaceholder,
  RegenerateAction: TileNodeRegenerateAction,
  Root: TileNodeRoot,
  StatusDot: TileNodeStatusDot,
  Subtitle: TileNodeSubtitle,
  Title: TileNodeTitle,
} as const
