import {
  BurstMonitorStageCard,
  type BurstMonitorStageCardProps,
  BurstMonitorStageGrid,
  type BurstMonitorStageGridProps,
  BurstMonitorStagePromptDrawer,
  type BurstMonitorStagePromptDrawerProps,
  BurstMonitorStageRoot,
  type BurstMonitorStageRootProps,
  BurstMonitorStageSceneLockBanner,
  type BurstMonitorStageSceneLockBannerProps,
  BurstMonitorStageToolbar,
  type BurstMonitorStageToolbarProps,
} from "./burst-monitor-stage"
import { CastingStudioRoot } from "./casting-studio"
import {
  CharacterSheetTrayCard,
  type CharacterSheetTrayCardProps,
  CharacterSheetTrayHeader,
  type CharacterSheetTrayHeaderProps,
  CharacterSheetTrayRoot,
  type CharacterSheetTrayRootProps,
} from "./character-sheet-tray"
import {
  MediaLightboxRoot,
  type MediaLightboxRootProps,
} from "./media-lightbox"
import {
  SceneSetupStageBriefInput,
  type SceneSetupStageBriefInputProps,
  SceneSetupStageDropzone,
  type SceneSetupStageDropzoneProps,
  SceneSetupStageRoot,
  type SceneSetupStageRootProps,
  SceneSetupStageSubmitBar,
  type SceneSetupStageSubmitBarProps,
} from "./scene-setup-stage"
import {
  SelfieStageDropzone,
  type SelfieStageDropzoneProps,
  SelfieStageForm,
  type SelfieStageFormProps,
  SelfieStageRoot,
  type SelfieStageRootProps,
  SelfieStageSteerInput,
  type SelfieStageSteerInputProps,
} from "./selfie-stage"
import {
  StudioShellHeader,
  type StudioShellHeaderProps,
  StudioShellMain,
  type StudioShellMainProps,
  StudioShellRoot,
  type StudioShellRootProps,
  StudioShellStageIndicator,
  type StudioShellStageIndicatorProps,
  StudioShellStatusFooter,
  type StudioShellStatusFooterProps,
} from "./studio-shell"
import {
  StudioThreadsSidebar,
  type StudioThreadsSidebarProps,
} from "./studio-threads-sidebar"
import {
  UploadEmptyTrigger,
  type UploadEmptyTriggerProps,
} from "./upload-empty-trigger"
import {
  VariantGridStageActionFooter,
  type VariantGridStageActionFooterProps,
  VariantGridStageCard,
  type VariantGridStageCardProps,
  VariantGridStageGrid,
  type VariantGridStageGridProps,
  VariantGridStageIdentityBanner,
  type VariantGridStageIdentityBannerProps,
  VariantGridStageRoot,
  type VariantGridStageRootProps,
} from "./variant-grid-stage"

/** Compound component namespace for Step 6 (6× 5-second Seedance 2.5 Draft Burst Monitor Wall). */
export const BurstMonitorStage = {
  Card: BurstMonitorStageCard,
  Grid: BurstMonitorStageGrid,
  PromptDrawer: BurstMonitorStagePromptDrawer,
  Root: BurstMonitorStageRoot,
  SceneLockBanner: BurstMonitorStageSceneLockBanner,
  Toolbar: BurstMonitorStageToolbar,
}

/** Compound component namespace for the top-level Casting & Burst Shooting Studio. */
export const CastingStudio = {
  Root: CastingStudioRoot,
}

/** Compound component namespace for the live background GPT Image 2.5 Sunburst character sheet tray. */
export const CharacterSheetTray = {
  Card: CharacterSheetTrayCard,
  Header: CharacterSheetTrayHeader,
  Root: CharacterSheetTrayRoot,
}

/** Compound component namespace for the native `<dialog>` media inspection lightbox. */
export const MediaLightbox = {
  Root: MediaLightboxRoot,
}

/** Compound component namespace for Step 4 & Step 5 (Scene Visual Still Setup & Burst Launch). */
export const SceneSetupStage = {
  BriefInput: SceneSetupStageBriefInput,
  Dropzone: SceneSetupStageDropzone,
  Root: SceneSetupStageRoot,
  SubmitBar: SceneSetupStageSubmitBar,
}

/** Compound component namespace for Step 1 (Selfie Upload & Face Variation Casting Director). */
export const SelfieStage = {
  Dropzone: SelfieStageDropzone,
  Form: SelfieStageForm,
  Root: SelfieStageRoot,
  SteerInput: SelfieStageSteerInput,
}

/** Compound component namespace for the 1.777 Studio outer frame, navigation bar, sidebar, and status footer. */
export const StudioShell = {
  Header: StudioShellHeader,
  Main: StudioShellMain,
  Root: StudioShellRoot,
  StageIndicator: StudioShellStageIndicator,
  StatusFooter: StudioShellStatusFooter,
  ThreadsSidebar: StudioThreadsSidebar,
}

/** Compound component namespace for Steps 2 & 3 (10-Variant Casting Grid & Cast Selection). */
export const VariantGridStage = {
  ActionFooter: VariantGridStageActionFooter,
  Card: VariantGridStageCard,
  Grid: VariantGridStageGrid,
  IdentityBanner: VariantGridStageIdentityBanner,
  Root: VariantGridStageRoot,
}

export {
  BurstMonitorStageCard,
  type BurstMonitorStageCardProps,
  BurstMonitorStageGrid,
  type BurstMonitorStageGridProps,
  BurstMonitorStagePromptDrawer,
  type BurstMonitorStagePromptDrawerProps,
  BurstMonitorStageRoot,
  type BurstMonitorStageRootProps,
  BurstMonitorStageSceneLockBanner,
  type BurstMonitorStageSceneLockBannerProps,
  BurstMonitorStageToolbar,
  type BurstMonitorStageToolbarProps,
  CastingStudioRoot,
  CharacterSheetTrayCard,
  type CharacterSheetTrayCardProps,
  CharacterSheetTrayHeader,
  type CharacterSheetTrayHeaderProps,
  CharacterSheetTrayRoot,
  type CharacterSheetTrayRootProps,
  MediaLightboxRoot,
  type MediaLightboxRootProps,
  SceneSetupStageBriefInput,
  type SceneSetupStageBriefInputProps,
  SceneSetupStageDropzone,
  type SceneSetupStageDropzoneProps,
  SceneSetupStageRoot,
  type SceneSetupStageRootProps,
  SceneSetupStageSubmitBar,
  type SceneSetupStageSubmitBarProps,
  SelfieStageDropzone,
  type SelfieStageDropzoneProps,
  SelfieStageForm,
  type SelfieStageFormProps,
  SelfieStageRoot,
  type SelfieStageRootProps,
  SelfieStageSteerInput,
  type SelfieStageSteerInputProps,
  StudioShellHeader,
  type StudioShellHeaderProps,
  StudioShellMain,
  type StudioShellMainProps,
  StudioShellRoot,
  type StudioShellRootProps,
  StudioShellStageIndicator,
  type StudioShellStageIndicatorProps,
  StudioShellStatusFooter,
  type StudioShellStatusFooterProps,
  StudioThreadsSidebar,
  type StudioThreadsSidebarProps,
  UploadEmptyTrigger,
  type UploadEmptyTriggerProps,
  VariantGridStageActionFooter,
  type VariantGridStageActionFooterProps,
  VariantGridStageCard,
  type VariantGridStageCardProps,
  VariantGridStageGrid,
  type VariantGridStageGridProps,
  VariantGridStageIdentityBanner,
  type VariantGridStageIdentityBannerProps,
  VariantGridStageRoot,
  type VariantGridStageRootProps,
}
