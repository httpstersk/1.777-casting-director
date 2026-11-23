/**
 * Semantic icon names. Components import the job an icon does, never the glyph,
 * so one action always wears the same icon everywhere.
 *
 * Weight policy: every icon is Phosphor "light" (hairline), applied globally
 * through the `IconContext` in `app/layout.tsx`. Only glyphs whose meaning is
 * a solid shape (play, pause) use `weight="fill"`.
 * Size policy: icons take their size from the enclosing Button; set `size-*`
 * only in empty or error states (`size-5`).
 */
export {
  ArrowCounterClockwise as RegenerateIcon,
  ArrowRight as NextStepIcon,
  ArrowDown as MoveDownIcon,
  ArrowUp as MoveUpIcon,
  ArrowUp as SendIcon,
  ArrowsClockwise as SwapIcon,
  ArrowClockwise as RotateToolIcon,
  ArrowsOutCardinal as MoveToolIcon,
  ArrowUUpLeft as UndoIcon,
  ArrowUUpRight as RedoIcon,
  Copy as DuplicateIcon,
  CornersIn as CollapseViewIcon,
  CornersOut as ExpandViewIcon,
  Crosshair as FrameIcon,
  Eye as ShowIcon,
  EyeSlash as HideIcon,
  Magnet as SnapIcon,
  Resize as ScaleToolIcon,
  VideoCamera as CameraIcon,
  ArrowsCounterClockwise as ResetIcon,
  ArrowUpRight as ProceedIcon,
  CaretDown as ExpandIcon,
  ChatCircleDots as DiscussIcon,
  Check as CheckIcon,
  CoatHanger as WardrobeIcon,
  FastForward as SkipIcon,
  SmileyNervous as SmileyNervousIcon,
  HighDefinition as UpscaleIcon,
  MagnifyingGlass as SearchIcon,
  Minus as ZoomOutIcon,
  Pause as PauseIcon,
  PencilSimple as RenameIcon,
  Play as PlayIcon,
  Plus as AddIcon,
  Plus as ZoomInIcon,
  SidebarIcon as SidebarToggleIcon,
  SpeakerSimpleHigh as UnmutedIcon,
  SpeakerSimpleSlash as MutedIcon,
  Stop as StopIcon,
  Trash as DeleteIcon,
  UploadSimple as UploadIcon,
  UsersThree as CastIcon,
  WarningCircle as ErrorIcon,
  X as CloseIcon,
} from "@phosphor-icons/react"
