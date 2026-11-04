/**
 * Semantic icon names. Components import the job an icon does, never the glyph,
 * so one action always wears the same icon everywhere.
 *
 * Weight policy: every icon is Phosphor "regular". Only glyphs whose meaning is
 * a solid shape (play, pause) use `weight="fill"`.
 * Size policy: icons take their size from the enclosing Button; set `size-*`
 * only in empty or error states (`size-5`).
 */
export {
  ArrowCounterClockwise as RegenerateIcon,
  ArrowRight as NextStepIcon,
  ArrowsClockwise as SwapIcon,
  ArrowsCounterClockwise as ResetIcon,
  ArrowsOutSimple as ExpandIcon,
  ArrowUpRight as ProceedIcon,
  Check as CheckIcon,
  DownloadSimple as DownloadIcon,
  FastForward as SkipIcon,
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
  Trash as DeleteIcon,
  UploadSimple as UploadIcon,
  UsersThree as CastIcon,
  WarningCircle as ErrorIcon,
  X as CloseIcon,
} from "@phosphor-icons/react"
