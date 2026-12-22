import type { CanvasStepId } from "@/lib/atoms"
import { STEP_GROUP_SPECS } from "@/lib/canvas/layout"
import type { PipelineCounts } from "@/lib/canvas/pipeline-counts"
import {
  canSkipToSheets,
  isCastingSkipped,
  isReferenceSkipped,
  resolveStepBusy,
} from "@/lib/canvas/step-status"
import {
  MAX_DIRECTOR_FRAMES,
  MAX_PROP_SHEETS,
  MAX_REFERENCE_IMAGES,
  MAX_UPLOADED_SHEETS,
} from "@/lib/pipeline/constants"

/** Compact role badge shown inside a step's hint popover and the Studio Guide. */
export type StepRequirement = "Auto" | "Core" | "Optional" | "Output" | "Start"

/** Static hint metadata for one pipeline step on the canvas. */
export interface StepHintContent {
  /** Quiet one-line caption shown above the step group when Canvas Hints are on. */
  canvasCaption: string
  /** Two-digit step badge (`"01"`–`"11"`). */
  code: string
  /** Short classification badge (`Start`, `Core`, `Optional`, `Auto`, `Output`). */
  requirement: StepRequirement
  /** Keyboard shortcut key that glides the camera to this step (`"1"`–`"9"`, `"0"`, `"⇧1"`). */
  shortcut: string
  /** Step identifier. */
  stepId: CanvasStepId
  /** One-sentence description of what this step does and passes forward. */
  summary: string
  /** Two or three practical tips highlighting controls and shortcuts for this step. */
  tips: readonly string[]
  /** Short step name matching `STEP_GROUP_SPECS`. */
  title: string
}

/** Canonical UX hints for every pipeline step on the canvas (`01` through `11`). */
export const STEP_HINTS: Readonly<Record<CanvasStepId, StepHintContent>> = {
  reference: {
    canvasCaption: `Drop 1–${MAX_REFERENCE_IMAGES} portraits of your subject, tune styling, or skip to Sheets`,
    code: "01",
    requirement: "Start",
    shortcut: "1",
    stepId: "reference",
    summary: `Start with 1 to ${MAX_REFERENCE_IMAGES} clear photos of the same person (front, 3/4, profile) for stronger likeness. Set how far to push styling, add optional wardrobe photos or era notes, optionally attach character props in 02—Props, and launch casting.`,
    tips: [
      `Upload up to ${MAX_REFERENCE_IMAGES} angles of the same person so Casting and the final 16:9 Character Sheet capture true 3D facial likeness.`,
      "Vividness runs from Low (natural, everyday) to High (avant-garde features, bold styling, and sculptural wardrobe).",
      "Attach clothing logos, specific jewelry, or signature objects in 02—Props before clicking Generate cast or Generate sheet to bake them into the character.",
      "Turn on Skip casting to generate a character sheet straight from your photos, or click Skip to Sheets if you already have sheets.",
      "Facial wireframe adds a green facial topology guide to the portrait panel of generated sheets.",
    ],
    title: "Reference",
  },
  props: {
    canvasCaption: `Optional · up to ${MAX_PROP_SHEETS} character props baked into Casting & Sheets`,
    code: "02",
    requirement: "Optional",
    shortcut: "2",
    stepId: "props",
    summary:
      "Optionally attach character-defining props — clothing logos, specific necklaces or jewelry, or favourite signature objects — to include in Casting, Character Sheets, Previz, and Bursts.",
    tips: [
      `Drop up to ${MAX_PROP_SHEETS} prop images and give each a short name (e.g. "Silver wolf necklace" or "Jacket chest logo") so the agents place it accurately.`,
      "Included props are woven directly into 03—Casting portraits and 04—Sheets turnarounds as part of the character, even in Skip casting mode.",
      "Use the Include switch to toggle any prop in or out of Casting, Sheets, Previz, and Bursts without deleting it.",
    ],
    title: "Props",
  },
  casting: {
    canvasCaption: "Pick your favorite looks — sheets build automatically",
    code: "03",
    requirement: "Core",
    shortcut: "3",
    stepId: "casting",
    summary:
      "Generates 10 portrait variations from your reference and any included character props. Click any portraits you want in your cast — you can select multiple.",
    tips: [
      "Every selected portrait automatically queues a 16:9 turnaround sheet in 04—Sheets.",
      "Hover any portrait to regenerate that single slot without rerunning the whole grid.",
      "Click Stage scene at the bottom once your cast is picked to jump straight to 06—Scene.",
    ],
    title: "Casting",
  },
  sheets: {
    canvasCaption: "Character sheets (@Image 2+) and optional character voices",
    code: "04",
    requirement: "Core",
    shortcut: "4",
    stepId: "sheets",
    summary:
      "Holds 16:9 three-panel turnaround sheets for your cast, incorporating any attached props from 02—Props. You can also drop up to 6 of your own sheets here to bypass casting.",
    tips: [
      "Each sheet is tagged @Image 2, @Image 3, and so on for downstream video prompts.",
      "Attach an optional 2–30s MP3, WAV, or M4A clip here, or design 3 Seed Audio 1.5 voice options in 05—Video Sheets.",
      "Turn on Scene lighting in the header (after uploading a still in 06) to match the scene's lighting on new sheets.",
    ],
    title: "Sheets",
  },
  videoSheets: {
    canvasCaption:
      "Optional · design character voices and 10s talking + turnaround video sheets",
    code: "05",
    requirement: "Optional",
    shortcut: "5",
    stepId: "videoSheets",
    summary:
      "Builds a 10-second split-screen video sheet per character (talking close-up on the left, simultaneous silent full-body 360° turnaround on the right) with their voice built in.",
    tips: [
      "No voice uploaded yet? Click Design 3 voices to invent three character-first personas with Seed Audio 1.5 and audition A, B, and C.",
      "Use Voice accent to pick a regional preset or type any custom accent—applied to both voice auditions and the talking video sheet.",
      "Describe signature moves or mannerisms (e.g. a wry laugh or drawing twin blades) before generating the split-screen talking close-up + silent 360° turnaround clip.",
      "Keep Use in Director on to send finished video sheets downstream to Seedance 2.6 and HappyWan, or skip straight to 06—Scene.",
    ],
    title: "Video Sheets",
  },
  scene: {
    canvasCaption:
      "Drop a 16:9 scene still or 2–6 mood board refs, brief the action, and pick bursts",
    code: "06",
    requirement: "Core",
    shortcut: "6",
    stepId: "scene",
    summary:
      "Upload 1 location still (@Image 1) to lock an exact set, or 2–6 images as a visual mood board so the AI agent analyses and blends their styles for inserting your cast.",
    tips: [
      "1 image locks that location's geography and reads its camera, lens, and stock look for 11—Director.",
      "2–6 images switch to Mood Board mode: the AI agent synthesizes a blended visual world (editable in Style blend) so your cast drops naturally into a fusion of styles.",
      "Framing is enabled by default for fast 5s coverage; toggle extra camera grammars or enable the separate Scene Digest row (30s · 60 cuts) and describe the entire storyline for full multi-location coverage.",
      "You can shoot bursts right after uploading, or visit 07—Previz first to block the room in 3D.",
    ],
    title: "Scene",
  },
  previz: {
    canvasCaption: "Optional · 3D blocking sandbox for spatial layout & camera",
    code: "07",
    requirement: "Optional",
    shortcut: "7",
    stepId: "previz",
    summary:
      "Builds an interactive 3D blocking stage from your scene still, cast, and props so you can adjust positions and camera framing before shooting.",
    tips: [
      "Click any object to select it, then use W (Move), E (Rotate), R (Scale), X (World/Object axes), and M for fullscreen.",
      "Click Set blocking frame to save your current camera angle, and keep Use in Bursts on to pass it as spatial reference.",
      "Basic shapes are instant and free; enable High-fidelity meshes only when you want full 3D models built for cast and props.",
    ],
    title: "Previz",
  },
  bursts: {
    canvasCaption: "5s camera bursts & 30s Scene Digest (60 timed cuts) · preview or reshoot",
    code: "08",
    requirement: "Auto",
    shortcut: "8",
    stepId: "bursts",
    summary:
      "Shoots 5-second camera-grammar bursts (A–F) and/or a 30-second Scene Digest (G, 60 explicit 0.5s timecoded hard cuts across your full storyline) for every method enabled in 06—Scene.",
    tips: [
      "Switch between 480p Draft, 720p, 1080p, and 4K in the header before shooting or regenerating a clip.",
      "Clips shot in 480p Draft mode show an Upscale 1080p button over the video once finished.",
      "Use Play all and Pause all at the bottom to compare active bursts side by side.",
      "Hover any finished clip to regenerate just that burst method.",
      "Finished bursts are automatically sent to 09—Selects to extract distinct cuts.",
    ],
    title: "Bursts",
  },
  selects: {
    canvasCaption: `Auto-extracted cuts · click + to pin up to ${MAX_DIRECTOR_FRAMES} stills`,
    code: "09",
    requirement: "Core",
    shortcut: "9",
    stepId: "selects",
    summary:
      "Automatically detects and extracts distinct camera cuts from every finished burst clip so you can cherry-pick the strongest stills.",
    tips: [
      `Scroll sideways along each row and click + on up to ${MAX_DIRECTOR_FRAMES} frames to send them forward in numbered order.`,
      "Selected stills populate 10—Shot List and become visual references for 11—Director.",
      "Use the refresh icon in any row's left column to re-run frame selection for that burst.",
    ],
    title: "Selects",
  },
  shotList: {
    canvasCaption: "Storyboard grid · drag panels to reorder or drop stills onto frames",
    code: "10",
    requirement: "Core",
    shortcut: "0",
    stepId: "shotList",
    summary:
      "Drafts a timed 4-column storyboard grid from your pinned stills, with drag-and-drop shot reordering, still assignment, and editable action, camera, dialogue, and duration per panel.",
    tips: [
      "Drag any panel's header to reorder shots across the grid, or drag stills from the top filmstrip onto any panel.",
      "Hand-edited panels are protected and will never be overwritten when you click Redraft.",
      "Writing a freeform brief in 11—Director automatically skips the storyboard (your shots stay saved if you clear the brief).",
    ],
    title: "Shot List",
  },
  director: {
    canvasCaption: "Direct two videos, export prompts, or iterate in chat",
    code: "11",
    requirement: "Output",
    shortcut: "⇧1",
    stepId: "director",
    summary:
      "Directs two videos — V1 (continuous shot) and V2 (multi-shot cut) — from your sheets, video sheets, stills, camera report, and shot list or brief.",
    tips: [
      "Pick 15s, 20s, or 30s duration, or switch on Prompts only to export the prompt files without rendering video.",
      "On any finished draft, click the HD icon to upscale to 1080p or the chat icon (⌘J) to revise it with the Director.",
      "Expand Camera at the top to tweak the camera, lens, and film stock line read from your scene still.",
    ],
    title: "Director",
  },
}

/** Ordered list of all 11 step hints, matching the left-to-right canvas order. */
export const ORDERED_STEP_HINTS: readonly StepHintContent[] =
  STEP_GROUP_SPECS.map((spec) => STEP_HINTS[spec.stepId])

/** Returns the previous and next step IDs along the 11-step canvas pipeline. */
export function getAdjacentStepIds(stepId: CanvasStepId): {
  next: CanvasStepId | null
  previous: CanvasStepId | null
} {
  const index = STEP_GROUP_SPECS.findIndex((spec) => spec.stepId === stepId)
  if (index < 0) return { next: null, previous: null }
  return {
    next: STEP_GROUP_SPECS[index + 1]?.stepId ?? null,
    previous: STEP_GROUP_SPECS[index - 1]?.stepId ?? null,
  }
}

/**
 * Returns the single step on the canvas where the user should most likely act
 * right now, derived purely from the shared pipeline counts.
 */
export function resolveRecommendedNextStepId(
  counts: PipelineCounts
): CanvasStepId {
  const hasCast = counts.selectedCount > 0
  const hasAnyStart =
    Boolean(counts.selfieImage) ||
    Boolean(counts.castingRun) ||
    counts.uploadedSheetsCount > 0

  if (!hasAnyStart) return "reference"
  if (counts.castingIsBusy) return "casting"
  if (!hasCast) {
    if (counts.readyVariantsCount > 0 && !isCastingSkipped(counts)) {
      return "casting"
    }
    return counts.isDirectCast || counts.selfieImage ? "reference" : "sheets"
  }
  if (counts.sheetsIsBusy && !counts.sceneStillImage) return "sheets"
  if (!counts.sceneStillImage) return "scene"
  if (counts.burstsIsBusy) return "bursts"
  if (!counts.burstRun) return "scene"
  if (counts.selectsIsBusy && counts.selectedFramesCount === 0) return "selects"
  if (counts.readyBurstsCount > 0 && counts.directorFramesCount === 0) {
    return "selects"
  }
  if (
    counts.directorFramesCount > 0 &&
    !counts.directorRun &&
    !counts.isStoryboardDisabled &&
    counts.shotCount === 0
  ) {
    return "shotList"
  }
  return "director"
}

/**
 * Returns a live, one-sentence contextual hint tailored to what is happening in
 * `stepId` right now. Never hardcodes status literals directly — relies on
 * `PipelineCounts` and `step-status.ts` selectors.
 */
export function resolveStepLiveHint(
  stepId: CanvasStepId,
  counts: PipelineCounts
): string {
  const isBusy = resolveStepBusy(stepId, counts)

  switch (stepId) {
    case "reference":
      if (isReferenceSkipped(counts)) {
        return "Bypassed — you uploaded character sheets directly in 04—Sheets."
      }
      if (!counts.selfieImage) {
        return canSkipToSheets(counts)
          ? "Start here: drop a portrait, or skip to Sheets."
          : "Drop a reference portrait photo to start casting."
      }
      if (counts.castingIsBusy) {
        return "Casting is running — watch the 10 portraits stream into 03—Casting."
      }
      if (!counts.castingRun) {
        return counts.isDirectCast
          ? "Portrait ready. Optionally attach character props in 02—Props, then click Generate sheet."
          : "Portrait ready. Tune Vividness, add wardrobe notes or 02—Props, then click Generate cast."
      }
      return "Reference locked. Swap the photo or tweak notes anytime to recast."

    case "props":
      if (counts.propCounts.total === 0) {
        return `Optional — attach up to ${MAX_PROP_SHEETS} clothing logos, jewelry, or signature objects to bake into 03—Casting and 04—Sheets.`
      }
      return `${counts.propCounts.included} of ${counts.propCounts.total} prop${counts.propCounts.total === 1 ? "" : "s"} included in Casting, Sheets, Previz, and Bursts.`

    case "casting":
      if (isCastingSkipped(counts)) {
        return "Skipped — your cast goes straight into 04—Sheets."
      }
      if (isBusy) {
        return counts.readyVariantsCount > 0
          ? `${counts.readyVariantsCount} of 10 portraits ready — you can start clicking favorites now.`
          : "Designing 10 casting looks from your reference portrait…"
      }
      if (counts.readyVariantsCount === 0) {
        return "Upload a portrait and click Generate cast in 01—Reference to populate this grid."
      }
      if (counts.mainSelectedCount === 0) {
        return "Click one or more portraits to cast them — character sheets generate automatically."
      }
      return `${counts.mainSelectedCount} selected. Pick more looks, or click Stage scene below to move to 06—Scene.`

    case "sheets":
      if (isBusy) {
        return `Compositing ${counts.pendingSheetsCount} turnaround sheet${counts.pendingSheetsCount === 1 ? "" : "s"}… You can upload a scene still in 06 meanwhile.`
      }
      if (counts.selectedCount === 0) {
        return `Select portraits in 03—Casting, or drop up to ${MAX_UPLOADED_SHEETS} of your own 16:9 sheets right here.`
      }
      return `${counts.readySheetsCount} of ${counts.selectedCount} sheets ready. Open 05—Video Sheets to design voices & turnaround clips, or click Stage scene.`

    case "videoSheets":
      if (counts.selectedCount === 0) {
        return "Optional — select or upload cast in 04—Sheets to design Seed Audio 1.5 voices and 10s video sheets."
      }
      if (isBusy) {
        return counts.videoSheetGeneratingCount > 0
          ? `Rendering character video sheet${counts.videoSheetGeneratingCount === 1 ? "" : "s"} (${counts.readyVideoSheetsCount}/${counts.selectedCount} ready)…`
          : "Designing 3 Seed Audio 1.5 voice auditions from your character sheet…"
      }
      if (counts.readyVideoSheetsCount > 0) {
        return `${counts.readyVideoSheetsCount} of ${counts.selectedCount} video sheets ready. Toggle Use in Director or move to 06—Scene.`
      }
      if (counts.missingVoiceCount > 0) {
        return `Optional — design 3 Seed Audio 1.5 voices per character or upload audio, then render 10s speaking + turnaround video sheets.`
      }
      return "Voices ready. Add signature move notes and click Generate video sheet, or skip straight to 06—Scene."

    case "scene":
      if (counts.selectedCount === 0 && !counts.sceneStillImage) {
        return "Select or upload a cast first, then drop 1 scene still or 2–6 mood board refs here."
      }
      if (!counts.sceneStillImage) {
        return "Drop 1 location still to lock a set, or 2–6 images to build an AI-blended mood board."
      }
      if (counts.burstsIsBusy) {
        return "Bursts are shooting — watch the monitor tiles stream in 08—Bursts."
      }
      if (counts.enabledBurstsCount === 0) {
        return "Turn on at least one burst method below before shooting."
      }
      if (!counts.burstRun) {
        return (counts.sceneImageCount ?? 0) > 1
          ? `Mood board ready (${counts.sceneImageCount} refs) — tweak Style blend if needed, then shoot ${counts.enabledBurstsCount} burst${counts.enabledBurstsCount === 1 ? "" : "s"}.`
          : `Ready to shoot ${counts.enabledBurstsCount} burst${counts.enabledBurstsCount === 1 ? "" : "s"} — or block the room in 07—Previz first.`
      }
      return "Adjust the mood board, brief, or burst methods anytime to reshoot coverage."

    case "previz":
      if (isBusy) {
        return counts.previzHighFidelity
          ? `Building 3D previz (${counts.previzMeshes.ready}/${counts.previzMeshes.total} meshes)…`
          : "Blocking the 3D scene from your still and cast…"
      }
      if (!counts.sceneStillImage || counts.selectedCount === 0) {
        return "Optional — finish your cast and drop a scene still in 06 to unlock 3D blocking."
      }
      if (!counts.previzState) {
        return "Optional — click Build previz to block the room in 3D, or skip straight to shooting Bursts."
      }
      return "Drag objects with W / E / R, press M for fullscreen, and click Set blocking frame to lock your angle."

    case "bursts":
      if (isBusy) {
        return counts.readyBurstsCount > 0
          ? `${counts.readyBurstsCount} of ${counts.plannedBurstsCount} bursts ready — cuts are already extracting in 09—Selects.`
          : "Staging and rendering your camera bursts…"
      }
      if (counts.readyBurstsCount === 0) {
        return "Drop a scene still and click Shoot bursts in 06—Scene to generate coverage clips."
      }
      return `${counts.readyBurstsCount} burst clip${counts.readyBurstsCount === 1 ? "" : "s"} ready. Preview with Play all, then pick stills in 09—Selects.`

    case "selects":
      if (isBusy && counts.selectedFramesCount === 0) {
        return "Detecting distinct camera cuts from your burst clips…"
      }
      if (counts.selectedFramesCount === 0) {
        return "Finished clips from 08—Bursts automatically break into selectable stills here."
      }
      if (counts.directorFramesCount === 0) {
        return `${counts.selectedFramesCount} cuts extracted. Hover stills and click + to pin up to ${MAX_DIRECTOR_FRAMES} for Shot List & Director.`
      }
      return `${counts.directorFramesCount} of ${MAX_DIRECTOR_FRAMES} stills pinned. Adjust your picks or move to 10—Shot List.`

    case "shotList":
      if (counts.isStoryboardDisabled) {
        return "Skipped while a written Director brief is active in 11—Director. Clear the brief to resume."
      }
      if (isBusy) {
        return "Drafting timed shots from your pinned stills…"
      }
      if (counts.directorFramesCount === 0 && counts.shotCount === 0) {
        return "Pin stills in 09—Selects to auto-draft a storyboard, or click Add shot to build one by hand."
      }
      return `${counts.shotCount} shot${counts.shotCount === 1 ? "" : "s"} in storyboard. Tweak action, dialogue, or duration, then head to 11—Director.`

    case "director":
      if (isBusy) {
        return counts.readyDirectorVideosCount > 0
          ? `${counts.readyDirectorVideosCount} of 2 drafts ready — rendering the remaining variation…`
          : "Directing your two videos (V1 continuous shot & V2 multi-shot cut)…"
      }
      if (counts.readyDirectorVideosCount > 0) {
        return "Drafts ready. Upscale your favorite to 1080p, or click the chat icon (⌘J) to iterate on new takes."
      }
      if (counts.directorFramesCount === 0) {
        return "Pin at least one still in 09—Selects to unlock the Director."
      }
      return "Choose 15s, 20s, or 30s, review the Camera line, and click Direct drafts."
  }
}
