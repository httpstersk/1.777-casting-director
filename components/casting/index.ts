import { CastingStudioRoot } from "./casting-studio"
import {
  MediaLightboxRoot,
  type MediaLightboxRootProps,
} from "./media-lightbox"
import { StudioShellRoot, type StudioShellRootProps } from "./studio-shell"
import {
  StudioThreadsSidebar,
  type StudioThreadsSidebarProps,
} from "./studio-threads-sidebar"

/** Compound component namespace for the top-level Casting & Burst Shooting Studio. */
export const CastingStudio = {
  Root: CastingStudioRoot,
}

/** Compound component namespace for the native `<dialog>` media inspection lightbox. */
export const MediaLightbox = {
  Root: MediaLightboxRoot,
}

/** Compound component namespace for the Studio outer frame and thread history sidebar. */
export const StudioShell = {
  Root: StudioShellRoot,
  ThreadsSidebar: StudioThreadsSidebar,
}

export {
  CastingStudioRoot,
  MediaLightboxRoot,
  type MediaLightboxRootProps,
  StudioShellRoot,
  type StudioShellRootProps,
  StudioThreadsSidebar,
  type StudioThreadsSidebarProps,
}
