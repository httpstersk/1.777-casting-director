import { CastingStudioRoot } from "./casting-studio"
import { StudioShellRoot, type StudioShellRootProps } from "./studio-shell"
import {
  ThreadsSidebar,
  type ThreadsSidebarRootProps,
} from "./threads-sidebar/threads-sidebar"

/** Compound component namespace for the top-level Casting & Burst Shooting Studio. */
export const CastingStudio = {
  Root: CastingStudioRoot,
}

/** Compound component namespace for the Studio outer frame and thread history sidebar. */
export const StudioShell = {
  Root: StudioShellRoot,
  ThreadsSidebar: ThreadsSidebar.Root,
}

export {
  CastingStudioRoot,
  StudioShellRoot,
  type StudioShellRootProps,
  ThreadsSidebar,
  type ThreadsSidebarRootProps,
}
