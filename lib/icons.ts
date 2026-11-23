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
  ArrowCounterClockwiseIcon as RegenerateIcon,
  ArrowRightIcon as NextStepIcon,
  ArrowDownIcon as MoveDownIcon,
  ArrowUpIcon as MoveUpIcon,
  ArrowUpIcon as SendIcon,
  ArrowsClockwiseIcon as SwapIcon,
  ArrowClockwiseIcon as RotateToolIcon,
  ArrowsOutCardinalIcon as MoveToolIcon,
  ArrowUUpLeftIcon as UndoIcon,
  ArrowUUpRightIcon as RedoIcon,
  CopyIcon as DuplicateIcon,
  CornersInIcon as CollapseViewIcon,
  CornersOutIcon as ExpandViewIcon,
  CrosshairIcon as FrameIcon,
  EyeIcon as ShowIcon,
  EyeSlashIcon as HideIcon,
  MagnetIcon as SnapIcon,
  ResizeIcon as ScaleToolIcon,
  VideoCameraIcon as CameraIcon,
  ArrowsCounterClockwiseIcon as ResetIcon,
  ArrowUpRightIcon as ProceedIcon,
  CaretDownIcon as ExpandIcon,
  ChatCircleDotsIcon as DiscussIcon,
  CheckIcon as CheckIcon,
  CoatHangerIcon as WardrobeIcon,
  FastForwardIcon as SkipIcon,
  SmileyNervousIcon as SmileyNervousIcon,
  SparkleIcon as VividnessIcon,
  HighDefinitionIcon as UpscaleIcon,
  MagnifyingGlassIcon as SearchIcon,
  MinusIcon as ZoomOutIcon,
  PauseIcon as PauseIcon,
  PencilSimpleIcon as RenameIcon,
  PlayIcon as PlayIcon,
  PlusIcon as AddIcon,
  PlusIcon as ZoomInIcon,
  SidebarIcon as SidebarToggleIcon,
  SpeakerSimpleHighIcon as UnmutedIcon,
  SpeakerSimpleSlashIcon as MutedIcon,
  StopIcon as StopIcon,
  TrashIcon as DeleteIcon,
  UploadSimpleIcon as UploadIcon,
  UsersThreeIcon as CastIcon,
  WarningCircleIcon as ErrorIcon,
  XIcon as CloseIcon,
} from "@phosphor-icons/react"
