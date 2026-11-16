"use client"

import { Handle, Position } from "@xyflow/react"
import {
  type ComponentPropsWithoutRef,
  createContext,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  use,
} from "react"

import {
  GeneratingPlaceholder,
  type GeneratingPlaceholderProps,
} from "@/components/canvas/media/generating-placeholder"
import { Badge, type BadgeProps } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { RegenerateIcon } from "@/lib/icons"
import { cn } from "@/lib/utils"

/** Shared render state passed from {@link TileNodeRoot} to its parts via context. */
export interface TileNodeContextValue {
  /** Whether fine metadata (subtitles, hover actions) should render at the current zoom level. */
  isDetailVisible: boolean
}

const TileNodeContext = createContext<TileNodeContextValue | null>(null)

/** Reads the nearest {@link TileNodeRoot}'s render state. Throws outside a `TileNode.Root`. */
function useTileNodeContext(): TileNodeContextValue {
  const context = use(TileNodeContext)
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
  /** `"solid"` (filled, high-emphasis) or `"flat"` (raised surface, default). */
  variant?: "flat" | "solid"
}

/**
 * Small circular icon button for the hover-revealed action tray, e.g. regenerate,
 * inspect, remove, or replace. Stops click propagation so the tile beneath it does
 * not also handle the click (most tiles toggle selection).
 */
function TileNodeActionButton({
  className,
  onClick,
  variant = "flat",
  ...props
}: TileNodeActionButtonProps) {
  return (
    <Button
      className={className}
      onClick={(event) => {
        event.stopPropagation()
        onClick(event)
      }}
      size="icon-sm"
      variant={variant === "solid" ? "default" : "raised"}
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
    <div className="nodrag nopan absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
      {children}
    </div>
  )
}

/** Props for {@link TileNodeBadge}. */
export interface TileNodeBadgeProps {
  children: ReactNode
  className?: string
  /** `"flat"` (default) rests on the tile; `"solid"` marks a selected or primary tile. */
  variant?: BadgeProps["variant"]
}

/** Top-left pill badge (slot number, `@Image` reference tag, or burst ID). */
function TileNodeBadge({ children, className, variant }: TileNodeBadgeProps) {
  return (
    <Badge className={className} variant={variant}>
      {children}
    </Badge>
  )
}

/** Props for {@link TileNodeFooter}. */
export interface TileNodeFooterProps {
  children: ReactNode
  /** `"row"` (title + trailing meta, the default) or `"column"` (stacked title/subtitle). */
  layout?: "column" | "row"
}

/**
 * Caption bar below the tile's media area. Fixed at 56px (`h-14`, the layout's
 * `TILE_FOOTER_HEIGHT`) so every tile, placeholder, and empty slot shares one
 * media edge and one caption edge regardless of state.
 */
function TileNodeFooter({ children, layout = "row" }: TileNodeFooterProps) {
  return (
    <div
      className={cn(
        "flex h-14 shrink-0 overflow-hidden px-2.5 py-1.5",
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

/** Props for {@link TileNodeMedia}. */
export interface TileNodeMediaProps {
  children: ReactNode
}

/**
 * Media area hosting an image, video, or placeholder. It fills whatever the
 * node box leaves above the fixed {@link TileNodeFooter}, so the media's
 * aspect ratio comes from `lib/canvas/layout.ts` alone (16:9 for full-module
 * tiles, 13:15 for half-module portraits) instead of a per-tile class.
 */
function TileNodeMedia({ children }: TileNodeMediaProps) {
  return (
    <div className="relative min-h-0 w-full flex-1 overflow-hidden">
      {children}
    </div>
  )
}

/** Props for {@link TileNodePlaceholder}. */
export interface TileNodePlaceholderProps extends Omit<
  GeneratingPlaceholderProps,
  "aspectClassName" | "isDetailVisible"
> {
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
  subtitle,
  title,
  ...placeholderProps
}: TileNodePlaceholderProps) {
  const { isDetailVisible } = useTileNodeContext()
  const isBusy =
    placeholderProps.mode === "directing" ||
    placeholderProps.mode === "generating"

  return (
    <>
      <TileNodeMedia>
        <GeneratingPlaceholder
          {...placeholderProps}
          aspectClassName="h-full"
          isDetailVisible={isDetailVisible}
          title={title}
        />
      </TileNodeMedia>

      <TileNodeFooter layout="column">
        {title && (
          <TileNodeTitle className={cn(isBusy && !subtitle && "text-shimmer")}>
            {title}
          </TileNodeTitle>
        )}
        {subtitle && (
          <TileNodeSubtitle
            className={cn(isBusy && "text-shimmer text-foreground")}
          >
            {subtitle}
          </TileNodeSubtitle>
        )}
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
      <RegenerateIcon aria-hidden="true" />
    </TileNodeActionButton>
  )
}

/** Props for {@link TileNodeSlot}. */
export interface TileNodeSlotProps {
  /**
   * When set, the whole slot renders as a `<button>` carrying these props
   * (click, drag-and-drop, `disabled`); otherwise it is a static `<div>`.
   */
  buttonProps?: Omit<ComponentPropsWithoutRef<"button">, "children" | "type">
  /** Icon shown in the round badge at the centre of the media frame. */
  icon: ReactNode
  /** Highlights the frame, e.g. while files are dragged over a drop target. */
  isActive?: boolean
  /** Whether the subtitle should render at the current zoom level. */
  isDetailVisible: boolean
  /** Secondary caption line under the title. */
  subtitle?: string
  /** Primary caption line. */
  title: string
}

/**
 * Empty or "add" stand-in for a tile that does not exist yet (no cast picked,
 * room for another prop). It is a complete tile with the same media frame and
 * fixed caption bar as {@link TileNodePlaceholder} and the finished tile, so
 * a column of slots, placeholders, and results reads as one even grid.
 */
function TileNodeSlot({
  buttonProps,
  icon,
  isActive = false,
  isDetailVisible,
  subtitle,
  title,
}: TileNodeSlotProps) {
  const isInteractive = buttonProps !== undefined

  const content = (
    <>
      <div className="relative min-h-0 w-full flex-1 p-2.5 pb-0">
        <div
          className={cn(
            "flex h-full w-full items-center justify-center rounded-inset bg-card transition-colors",
            isInteractive &&
              "group-hover:bg-accent group-disabled:group-hover:bg-card",
            isActive && "bg-accent"
          )}
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            {icon}
          </span>
        </div>
      </div>

      <TileNodeFooter layout="column">
        <TileNodeTitle>{title}</TileNodeTitle>
        {subtitle && isDetailVisible && (
          <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
        )}
      </TileNodeFooter>
    </>
  )

  const rootClassName =
    "studio-tile group relative flex h-full w-full flex-col overflow-hidden text-left select-none"

  if (isInteractive) {
    return (
      <button
        {...buttonProps}
        className={cn(
          rootClassName,
          "nodrag nopan focus-ring disabled:cursor-not-allowed disabled:opacity-40",
          buttonProps.className
        )}
        type="button"
      >
        {content}
      </button>
    )
  }

  return <div className={rootClassName}>{content}</div>
}

/** Props for {@link TileNodeRoot}. */
export interface TileNodeRootProps extends ComponentPropsWithoutRef<"div"> {
  /** Whether fine metadata and hover actions should render at the current zoom level. */
  isDetailVisible: boolean
  /** Renders the animated specular border beam around the tile (e.g. while generating or upscaling). */
  isGenerating?: boolean
  /** Optional negative phase offset (ms) so adjacent tiles sweep organically instead of in lockstep. */
  shimmerDelayMs?: number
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
  isGenerating = false,
  shimmerDelayMs,
  style,
  ...props
}: TileNodeRootProps) {
  const mergedStyle =
    shimmerDelayMs !== undefined
      ? { "--shimmer-delay": `${shimmerDelayMs}ms`, ...style }
      : style

  return (
    <TileNodeContext value={{ isDetailVisible }}>
      <div
        className={cn(
          "studio-tile group relative flex h-full w-full flex-col overflow-hidden text-left",
          isGenerating && "generating-border",
          className
        )}
        style={mergedStyle}
        {...props}
      >
        {children}
      </div>
    </TileNodeContext>
  )
}

/** Props for {@link TileNodeStatusDot}. */
export interface TileNodeStatusDotProps {
  /** Accessible text describing the status, visually hidden. */
  label: string
  tone: "error" | "pending" | "ready"
}

/** Small status chip (e.g. character-sheet progress) with a visually hidden label. */
function TileNodeStatusDot({ label, tone }: TileNodeStatusDotProps) {
  return (
    <span
      className={cn(
        "inline-flex size-6 items-center justify-center rounded-full bg-raised text-foreground",
        tone === "pending" && "generating-border [--border-beam-width:1px]"
      )}
    >
      {tone === "pending" ? (
        <Spinner size="xs" />
      ) : (
        <span
          className={cn(
            "size-2 rounded-full",
            tone === "ready" ? "bg-foreground" : "bg-destructive"
          )}
        />
      )}
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** Props for {@link TileNodeSubtitle}. */
export interface TileNodeSubtitleProps {
  children: ReactNode
  className?: string
}

/** Secondary footer line; hidden when `isDetailVisible` is false. */
function TileNodeSubtitle({ children, className }: TileNodeSubtitleProps) {
  const { isDetailVisible } = useTileNodeContext()
  if (!isDetailVisible) return null
  return (
    <p className={cn("truncate text-xs text-muted-foreground", className)}>
      {children}
    </p>
  )
}

/** Props for {@link TileNodeTitle}. */
export interface TileNodeTitleProps {
  children: ReactNode
  className?: string
}

/** Primary footer line (the tile's label). */
function TileNodeTitle({ children, className }: TileNodeTitleProps) {
  return (
    <p
      className={cn("truncate text-xs font-medium text-foreground", className)}
    >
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
 * <TileNode.Root isDetailVisible={isDetailVisible}>
 *   <TileNode.Media>
 *     <ProgressiveImage ... />
 *     <TileNode.Badge variant="solid">01</TileNode.Badge>
 *     <TileNode.Actions>
 *       <TileNode.RegenerateAction label="Regenerate Portrait 01" onClick={retry} />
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
  Media: TileNodeMedia,
  Placeholder: TileNodePlaceholder,
  RegenerateAction: TileNodeRegenerateAction,
  Root: TileNodeRoot,
  Slot: TileNodeSlot,
  StatusDot: TileNodeStatusDot,
  Subtitle: TileNodeSubtitle,
  Title: TileNodeTitle,
} as const
