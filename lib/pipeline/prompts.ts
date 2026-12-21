import {
  BURST_DEFINITIONS,
  type CastingVividness,
  DEFAULT_CASTING_VIVIDNESS,
  DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH,
  DIRECTOR_PROMPT_MAX_LENGTH,
  type DirectorTechniqueId,
  getBurstDurationSeconds,
  isSceneDigestBurst,
  normalizeBurstIds,
  SCENE_DIGEST_BURST_DURATION_SECONDS,
  SCENE_DIGEST_SHOT_CAMERA_MAX_LENGTH,
  SCENE_DIGEST_SHOT_DURATION_SECONDS,
  SCENE_DIGEST_SHOT_VISUAL_MAX_LENGTH,
  SkillName,
  WARDROBE_NOTES_MAX_LENGTH,
} from "./constants"
import {
  buildSceneDigestEditingRule,
  type SceneDigestReferenceBinding,
} from "./scene-digest"
import { resolveVideoModelOption, type VideoModelId } from "./video-models"
import type {
  BurstId,
  CharacterSheetReferenceMode,
  DirectorCameraReport,
  DirectorFrameRef,
  ShotListItem,
} from "./types"
import type { VideoSheetBinding } from "./voice-binding"

/** Options for building the Burst G (30s Scene Digest) 60-shot planner system prompt. */
export interface BuildSceneDigestPlannerSystemPromptOptions {
  /** Optional Camera Report look line (used when `visualStyle` is absent). */
  cameraLookLine?: string
  /** Optional user look note (up to 600 chars). */
  directorNotes?: string
  /** Target burst duration in seconds (defaults to 30). */
  durationSeconds?: number
  /** Ordered role-aware `@Image1..@Image8` reference bindings. */
  referenceBindings: readonly Pick<
    SceneDigestReferenceBinding,
    "bindingText" | "imageIndex" | "kind" | "label"
  >[]
  /** Full screenplay, scene description, or story pitch from the user. */
  sceneBrief?: string
  /** Optional blended mood board visual style description. */
  visualStyle?: string
}

/** Options for building the Burst Shooting Director system prompt. */
export interface BuildBurstShootingSystemPromptOptions {
  /** Ordered burst method IDs requested for this run (`A`–`G`). Defaults to Framing (`E`). */
  burstIds?: readonly BurstId[]
  /** Ordered list of selected character labels corresponding to `@Image (sceneImageCount + 1)..N`. */
  characterLabels: readonly string[]
  /** True when the previz blocking frame is the last reference image, after any prop sheets. */
  hasPreviz?: boolean
  /** Ordered list of included prop labels, referenced after the character sheets. */
  propLabels?: readonly string[]
  /** Optional scene description or dramatic action brief from the user. */
  sceneBrief?: string
  /** Number of uploaded scene images (`1` location still or `2`–`6` mood board refs; defaults to `1`). */
  sceneImageCount?: number
  /** Optional AI-synthesized or user-edited blended visual style brief for Mood Board mode. */
  sceneStyleBlend?: string
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
}

/** Options for building the Epic Director system prompt. */
export interface BuildEpicDirectorSystemPromptOptions {
  /** Optional creative brief from the user. */
  brief?: string
  /** Optional Camera Report read from the scene still. */
  cameraReport?: DirectorCameraReport
  /** Ordered character labels corresponding to `@Image 1..N`. */
  characterLabels: readonly string[]
  /** Optional explicit prompting technique override (`scene-director-seedance` or `scene-director-muse`). */
  directorTechnique?: DirectorTechniqueId
  /** Target duration in seconds applied to every variation. */
  durationSeconds: number
  /** Ordered selected stills corresponding to `@Image N+1..`. */
  frames: readonly Pick<
    DirectorFrameRef,
    "burstId" | "caption" | "timestampSeconds"
  >[]
  /** Optional user-edited shot list that drives the multi-shot cut (V2) only. */
  shotList?: readonly ShotListItem[]
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
  /** Video model the drafts render on; selects the director skill. Defaults to the studio default. */
  videoModel?: VideoModelId
  /** Characters that have a Character Video Sheet attached downstream (`CHARACTER VIDEO REFERENCES`). */
  videoSheetRefs?: readonly Pick<
    VideoSheetBinding,
    "label" | "signatureNotes"
  >[]
  /** Labels of the characters whose voice file is attached to the render. */
  voicedLabels?: readonly string[]
  /** Optional per-character voice accent overrides adjusted in Step 05 · Video Sheets. */
  voicedAccentOverrides?: readonly {
    label: string
    voiceAccent: string
  }[]
}

/** Options for building the Shot List Planner system prompt. */
export interface BuildShotListPlannerSystemPromptOptions {
  /** Ordered character labels corresponding to `@Image 1..N`. */
  characterLabels: readonly string[]
  /** Target total duration of the shots, in seconds. */
  durationSeconds: number
  /** Ordered selected stills corresponding to `@Image N+1..`. */
  frames: readonly Pick<
    DirectorFrameRef,
    "burstId" | "caption" | "timestampSeconds"
  >[]
  /** Slot mode: one entry per still, same order. Each slot's shot is written for its own still. */
  slots?: readonly {
    durationSeconds: number
    locked?: { action: string; camera: string; dialogue: string }
  }[]
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
}

/** One draft of a take, as the Epic Director chat sees it. */
export interface DirectorChatDraftContext {
  /** Error message when the draft failed. */
  error?: string
  /** Full Seedance prompt the draft was rendered from. */
  prompt: string
  /** Compact beat list the draft was planned with. */
  stageArchitecture: string
  /** Render state of the draft. */
  status: "error" | "generating" | "ready"
  /** Label naming the shot type and camera path. */
  styleLabel: string
  /** Slot: `1` is the continuous shot, `2` is the multi-shot cut. */
  variationNumber: number
}

/** One take (the original run is Take 1) as the Epic Director chat sees it. */
export interface DirectorChatTakeContext {
  takeNumber: number
  videos: readonly DirectorChatDraftContext[]
}

/** Options for building the Epic Director chat system prompt. */
export interface BuildDirectorChatSystemPromptOptions extends BuildEpicDirectorSystemPromptOptions {
  /** Every take so far, original run first. */
  takes: readonly DirectorChatTakeContext[]
}

/** Options for building the Frame Selects Editor system prompt. */
export interface BuildFrameSelectsSystemPromptOptions {
  /** Number of candidate frames attached after the character sheets. */
  candidateCount: number
  /** Ordered character labels for the attached character sheets. */
  characterLabels: readonly string[]
  /** Inclusive 1-based last frame number in this review batch (defaults to `candidateCount`). */
  endFrameNumber?: number
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
  /** Inclusive 1-based first frame number in this review batch (defaults to `1`). */
  startFrameNumber?: number
}

/** Options for building the Scene Camera Analyst system prompt. */
export interface BuildSceneCameraAnalystSystemPromptOptions {
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
}

/** Options for building the Scene Mood Board Analyst system prompt. */
export interface BuildSceneMoodBoardAnalystSystemPromptOptions {
  /** Number of mood board images attached (`2`–`6`). */
  imageCount: number
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
}

/** Options for building the Face Variation Casting Director system prompt. */
export interface BuildFaceVariationSystemPromptOptions {
  /** Ordered labels of attached character prop reference images placed after any wardrobe references. */
  propLabels?: readonly string[]
  /** Number of uploaded reference photos of the same person (`Image 1..R`, defaults to `1`). */
  referenceImageCount?: number
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
  /** Optional 1-line creative direction or world/era steering note from the user. */
  steeringNotes?: string
  /** Vividness / avant-gardeness tier controlling facial features, styling, and wardrobe. */
  vividness?: CastingVividness
  /** Number of wardrobe reference images attached after the person reference photo(s). */
  wardrobeImageCount?: number
  /** Optional text description of the wardrobe all variants should wear. */
  wardrobeNotes?: string
}

/** Options for building the Three-Panel Body Composite character sheet prompt. */
export interface BuildThreePanelCharacterSheetPromptOptions {
  /** Number of additional reference photos of the same person appended right after `reference image 1`. */
  additionalReferenceImageCount?: number
  /**
   * When true, the Portrait panel carries a lime-green facial topology
   * wireframe. Defaults to true.
   */
  facialWireframe?: boolean
  /**
   * When true, the final reference image is the uploaded scene still used
   * strictly as a lighting reference instead of default Cinematic Studio light.
   */
  hasSceneLightingRef?: boolean
  /** Optional blended mood board style/lighting cue when Step 06 is in mood board mode. */
  sceneLightingStyleNote?: string
  /** Canonical name, `Character 01` through `Character 10`. */
  label: string
  /** Ordered labels of attached character prop reference images placed after any wardrobe references. */
  propLabels?: readonly string[]
  /** How additional person reference photos relate to `reference image 1` (`"direct"` or `"supplementary"`). */
  referenceMode?: CharacterSheetReferenceMode
  /** Physical transformation details from the selected variant. */
  transformation: string
  /** Wardrobe and collar details from the selected variant. */
  wardrobe: string
  /** Number of wardrobe reference images attached after the subject reference photo(s). */
  wardrobeImageCount?: number
}

export { buildSceneDigestEditingRule } from "./scene-digest"

const LOOK_LINE_PATTERN = /^\s*(?:LOOK:|Simulated footage)/i
const STRUCTURED_SCENE_DIGEST_PATTERN = /^\s*VISUAL STYLE & FINISH:/i

/**
 * Moves the opening photographic look line (`LOOK:` or `Simulated footage…`)
 * to the front of a burst prompt so the still's cinematic style is read before
 * any camera or editing instruction. Prompts without a look line are unchanged.
 */
export function applyBurstLookFirstGuardrail(prompt: string): string {
  const lines = prompt.trim().split("\n")
  const lookIndex = lines.findIndex((line) => LOOK_LINE_PATTERN.test(line))
  if (lookIndex <= 0) return lines.join("\n")
  const [look] = lines.splice(lookIndex, 1)
  return [look, ...lines].join("\n")
}

/**
 * Ensures a Scene Digest (`Burst G`) prompt carries the exact interpolated
 * `EDITING RULE` block. Prompts already built with the deterministic
 * `VISUAL STYLE & FINISH:` structure are returned unchanged; legacy or raw
 * prompts receive the rule directly after any opening `LOOK:` paragraph.
 * Idempotent.
 */
export function applySceneDigestEditingRuleGuardrail(
  prompt: string,
  durationSeconds: number = SCENE_DIGEST_BURST_DURATION_SECONDS
): string {
  const trimmed = prompt.trim()
  if (STRUCTURED_SCENE_DIGEST_PATTERN.test(trimmed)) {
    return trimmed
  }
  const rule = buildSceneDigestEditingRule(durationSeconds)
  const withoutRule = trimmed
    .split(rule)
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  const lines = applyBurstLookFirstGuardrail(withoutRule).split("\n")
  if (!LOOK_LINE_PATTERN.test(lines[0] ?? "")) {
    return `${rule}\n\n${lines.join("\n")}`
  }
  const [look, ...rest] = lines
  const tail = rest.join("\n").replace(/^\n+/, "")
  return `${look}\n\n${rule}${tail ? `\n\n${tail}` : ""}`
}

/**
 * Builds the system instructions for the Burst Shooting Director agent.
 *
 * @param options - Character labels, optional scene brief, and skill discovery instructions.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildBurstShootingSystemPrompt(
  options: BuildBurstShootingSystemPromptOptions
): string {
  const {
    burstIds,
    characterLabels,
    hasPreviz = false,
    propLabels = [],
    sceneBrief,
    sceneImageCount = 1,
    sceneStyleBlend,
    skillInstructions,
  } = options
  const effectiveSceneImageCount = Math.max(1, sceneImageCount)
  const isMoodBoard = effectiveSceneImageCount > 1
  const requestedBurstIds = normalizeBurstIds(burstIds)
  const requestedBurstDefs = requestedBurstIds.map(
    (id) => BURST_DEFINITIONS.find((def) => def.burstId === id)!
  )
  const freezeBurstDefs = requestedBurstDefs.filter(
    (def) => !isSceneDigestBurst(def.burstId)
  )
  const hasFreezeBursts = freezeBurstDefs.length > 0
  const hasSceneDigest = requestedBurstDefs.some((def) =>
    isSceneDigestBurst(def.burstId)
  )
  const requestedBurstSummary = requestedBurstDefs
    .map(
      (def) =>
        `\`${def.burstId}\` (${def.title} / grammar: "${def.grammar}" / duration: ${def.durationSeconds}s)`
    )
    .join(", ")
  const burstNoun = requestedBurstDefs.length === 1 ? "burst" : "bursts"

  const firstCharacterImageIndex = effectiveSceneImageCount + 1
  const lastCharacterImageIndex =
    firstCharacterImageIndex + characterLabels.length - 1
  const characterRangeTag =
    characterLabels.length > 1
      ? `\`@Image ${firstCharacterImageIndex}\`..\`@Image ${lastCharacterImageIndex}\``
      : `\`@Image ${firstCharacterImageIndex}\``
  const sceneRangeTag = isMoodBoard
    ? `\`@Image 1\`..\`@Image ${effectiveSceneImageCount}\``
    : "`@Image 1`"
  const firstPropImageIndex = firstCharacterImageIndex + characterLabels.length
  const previzImageIndex = firstPropImageIndex + propLabels.length

  const sceneMappingLines = isMoodBoard
    ? Array.from(
        { length: effectiveSceneImageCount },
        (_, index) =>
          `- \`@Image ${index + 1}\` -> Uploaded Mood Board Style Reference ${index + 1} of ${effectiveSceneImageCount} (visual style, lighting, color palette, texture, atmosphere, and architectural/world DNA to blend with the other mood board references into ONE cohesive visual world — never a collage, split-screen, or literal single-photo copy; ignore any unrelated people in this reference unless the Scene Brief explicitly borrows their staging).`
      )
    : [
        "- `@Image 1` -> Uploaded 16:9 Scene Visual Still (environment, lighting, architecture, atmosphere, and staging reference when people appear in it — never keep a replaced person's face, hairstyle, or clothing unless the Scene Brief explicitly asks to keep an element such as their outfit).",
      ]

  const imageMappingLines = [
    ...sceneMappingLines,
    ...characterLabels.map(
      (label, index) =>
        `- \`@Image ${firstCharacterImageIndex + index}\` -> Three-Panel Body Composite Character Sheet for "${label}". Supplies facial identity, hairstyle, build, and clothing by default — if the Scene Brief specifies a wardrobe change or any other visual alteration for "${label}", honor that override while keeping "${label}"'s facial identity and all unaltered traits anchored to this sheet, and refer to this character strictly as "${label}" throughout every prompt. The Reference step's Facial Wireframe switch may have drawn a lime-green facial topology wireframe on the Portrait panel. If those lines are present, they are a guide and not part of the person. If they are absent, do not invent them.`
    ),
    ...propLabels.map(
      (label, index) =>
        `- \`@Image ${firstPropImageIndex + index}\` -> Prop Sheet for "${label}".`
    ),
    ...(hasPreviz
      ? [
        `- \`@Image ${previzImageIndex}\` -> Previz Blocking Frame (untextured 3D mock-up of where the cast and props stand).`,
      ]
      : []),
  ].join("\n")

  const moodBoardSection = isMoodBoard
    ? `\nMOOD BOARD STYLE BLEND (${effectiveSceneImageCount} REFERENCES: @Image 1..@Image ${effectiveSceneImageCount}):\n${
        sceneStyleBlend?.trim()
          ? `"${sceneStyleBlend.trim()}"\nFuse ${sceneRangeTag} according to this blended visual style brief so all ${effectiveSceneImageCount} references merge into ONE physically unified, shootable visual world.`
          : `Analyze ${sceneRangeTag} together as a visual mood board and fuse their strongest architectural motifs, surface materials, lighting philosophy, atmosphere, 4-part color palette, and optical rendering into ONE physically unified, shootable visual world.`
      }`
    : ""

  const propsRule =
    propLabels.length > 0
      ? `\n   - Prop sheets (\`@Image ${firstPropImageIndex}\`${propLabels.length > 1 ? `..@Image ${firstPropImageIndex + propLabels.length - 1}` : ""}) are character props (clothing logos/emblems, worn jewelry/accessories, or personal signature objects already integrated on the character sheet) and/or standalone set dressing and hand props: preserve exact design, artwork, materials, color, and real-world scale from each prop sheet; keep props worn or carried by a character consistent with their character sheet without duplicating them loosely in the environment, and feature standalone props only in bursts where they fit the action naturally, referencing each prop by its \`@Image\` tag when it appears. Never treat a prop sheet as a character or as the environment.`
      : ""

  const previzRule = hasPreviz
    ? `\n   - \`@Image ${previzImageIndex}\` is a rough 3D blocking mock-up. Use it ONLY for where each character and prop stands, how far apart they are, which way they face, and their relative scale. Grey mannequins are people who have no character sheet: render them as ordinary background people fitting the brief and environment, in the same position, posture and facing. Cast figures in the mock-up may stand where the brief says they sit: take posture from the brief and ${sceneRangeTag}. Never copy its look, materials, colors, lighting, mannequin faces, or labels, and never describe it as an image in a prompt. Identity and default wardrobe still come from the character sheets (with any wardrobe change or visual alteration requested in the Scene Brief taking precedence over the altered sheet trait), and environment and lighting from ${sceneRangeTag}.`
    : ""

  const briefSection = sceneBrief?.trim()
    ? `\nUSER SCENE BRIEF:\n"${sceneBrief.trim()}"\n${
        hasSceneDigest && hasFreezeBursts
          ? 'For Bursts A–F, compress this to one frozen peak dramatic instant and apply any requested wardrobe change or visual alteration. For Burst G (Scene Digest), DO NOT compress to a single instant — cover the ENTIRE scene or storyline chronologically across 30 seconds (60 explicit 0.5s timecoded hard cuts with extreme scale/angle/lens contrast), hitting every location, threshold, vehicle, prop, and key story beat while honoring every requested wardrobe or visual alteration.'
          : hasSceneDigest
            ? 'This is the full scene or storyline for Burst G (Scene Digest). DO NOT compress it into a single frozen instant — cover EVERY location, threshold, vehicle, prop, and key story beat chronologically across 30 seconds with 60 explicit 0.5-second timecoded hard cuts and extreme cut-to-cut contrast. Whenever the brief alters a character\'s wardrobe, hair, accessories, makeup, weathering, or other appearance traits shown on their character sheet, follow "Subject Visual Alterations & Wardrobe Overrides" in the skill so the brief takes precedence over those altered traits while the sheet stays anchored for facial identity and unaltered features.'
            : 'Incorporate this dramatic action, staging, and any requested wardrobe change or visual alteration to the cast into every requested burst. Whenever the brief alters a character\'s wardrobe, hair, accessories, makeup, weathering, or other appearance traits shown on their character sheet, follow "Subject Visual Alterations & Wardrobe Overrides" in the skill so the brief takes precedence over those altered traits while the sheet stays anchored for facial identity and unaltered features.'
      }`
    : hasSceneDigest
      ? `\nUSER SCENE BRIEF:\nNo explicit text brief provided — for Burst G (Scene Digest), expand ${sceneRangeTag}, the cast in ${characterRangeTag}, and any attached props into a relentless 30-second chronological visual scene digest (60 explicit 0.5s hard cuts slamming between extreme-wide architectural masters, exterior/interior thresholds, tight macro prop inserts, steep overheads, low angles, close-ups, and OTS reverses).`
      : `\nUSER SCENE BRIEF:\nNo explicit text brief provided — infer the dramatic action, tension, and atmosphere directly from ${sceneRangeTag} and the cast in ${characterRangeTag}.`

  const sceneDigestEditingRule = buildSceneDigestEditingRule(
    SCENE_DIGEST_BURST_DURATION_SECONDS
  )

  const sceneLookSourcePhrase = isMoodBoard
    ? `the blended mood board (${sceneRangeTag})`
    : "`@Image 1`"

  const freezeBurstLookRule = `   - LOOK FIRST, THEN HIGH-SPEED STROBE CAMERA BLOCK (BURSTS A–F): Open with the ${isMoodBoard ? "mood board's blended" : "still's"} look as the FIRST paragraph, before any camera, cut or editing instruction: \`Simulated footage shot on [plausible camera body] with [lens family] [focal length] at [aperture], [diffusion filter], 24fps, 180° shutter angle, [film stock] colors.\` followed by two or three sentences on what that capture does to ${sceneLookSourcePhrase}'s scene: highlight roll-off and diffusion, grain, aerial perspective, skin texture, light reflections, restrained digital sharpness and slight optical imperfections. Infer the setup from ${isMoodBoard ? "the mood board references and style blend" : "the still itself"}; never copy a fixed preset. Prefix that paragraph with \`LOOK:\`. Then add the high-speed strobe motor-drive Camera Block (20–25 razor-sharp static exposures of one frozen instant, 4–5 instantaneous 1-frame smash cuts per second at 0.18s–0.25s each, with zero camera movement, zero morphing, and zero transition frames inside any cut). ADJACENT-CUT WHIPLASH: never place polite or similar setups back-to-back — every single cut must violently break at least two visual axes from the previous cut (e.g. extreme-wide crashing into macro ECU, 18–24mm close-in slamming into 135–200mm compressed telephoto, worm's-eye snapping to steep overhead or opposing dutch tilt, left-edge flipping to right-edge or heavy foreground occlusion). The look paragraph also carries where the key light falls and how it rolls off, what stays sharp, how skin, fabric and shadow keep detail, zero motion blur and crisp focus on the subject plane, plus the verbatim gaffer Light & 4-part Independent Color System Lock (primary, secondary, shadow, highlight extracted from ${sceneLookSourcePhrase}, identical across every burst; in Burst B only capture texture varies per cut). Never write \`Cinematic\`, \`8K\`, \`Ultra realistic\`, \`HDR\`, and never use \`DO NOT DEVIATE\` or shouted rule framing. Physically plausible motivated light, no automatic face brightening, aerial perspective, real skin (pores, fine hairs, subsurface scattering), garment weight. COMPOSITION: every cut puts its focal point off-center (thirds, edge, low, high, over a shoulder), with leading lines, foreground layers, frames within frames or negative space guiding the eye; no cut is dead center.`

  const sceneDigestLookRule = `   - OPENING LOOK & EDITING RULE (BURST G — SCENE DIGEST, 30s, 60 TIMED CUTS): Open with the ${isMoodBoard ? "mood board's blended" : "still's"} look as the FIRST paragraph, before any camera, cut or editing instruction: \`Simulated footage shot on [plausible camera body] with [lens family] [focal length] at [aperture], [diffusion filter], 24fps, 180° shutter angle, [film stock] colors.\` followed by two or three sentences on what that capture does to ${sceneLookSourcePhrase}'s scene: highlight roll-off and diffusion, grain, aerial perspective, skin texture, light reflections, restrained digital sharpness and slight optical imperfections. Infer the setup from ${isMoodBoard ? "the mood board references and style blend" : "the still itself"}; never copy a fixed preset. Prefix it with \`LOOK:\`. Immediately AFTER that look paragraph, include this block VERBATIM:
     \`${sceneDigestEditingRule}\`
     The look carries one coherent palette and tonal response derived from ${sceneLookSourcePhrase} (geography, architecture, light sources, time of day, weather, cast skin and wardrobe) across all 60 timed cuts. Violently contrast scale, angle, lens, and exposure between every pair of adjacent cuts and never repeat a complete setup, while keeping white balance, palette and film response consistent with the opening look.`

  const openingBlockRule =
    hasSceneDigest && hasFreezeBursts
      ? `${freezeBurstLookRule}\n${sceneDigestLookRule}`
      : hasSceneDigest
        ? sceneDigestLookRule
        : freezeBurstLookRule

  const characterPlacementRule = isMoodBoard
    ? `   - MOOD BOARD STYLE BLEND & CHARACTER INSERTION: ${sceneRangeTag} is a **visual mood board** (${effectiveSceneImageCount} style references), NOT a single literal location photo. Synthesize ONE original, physically unified set and aesthetic blending the strongest environmental motifs, materials/textures, lighting plot, atmosphere, optical rendering, and 4-part color palette from ${sceneRangeTag}${sceneStyleBlend?.trim() ? " (guided by the MOOD BOARD STYLE BLEND above)" : ""}. Never generate a collage, split-screen, or clashing style shifts between cuts. Insert the cast (${characterLabels.map((label, idx) => `"${label}" from \`@Image ${firstCharacterImageIndex + idx}\``).join(", ")}) natively into this synthesized blended-style world — ignore and omit any unrelated people appearing in the mood board images (unless the Scene Brief explicitly asks to borrow a pose or staging from one reference). Keep exact facial identity, bone structure, build, and default wardrobe (or any Scene Brief override) anchored to ${characterRangeTag}, while rendering their skin, hair, clothing drape, shadows, grain, and optical edge softness fully unified with the blended mood board style so they look natively shot in that world, never pasted over a backdrop.`
    : `   - CHARACTER SWAP: Inspect \`@Image 1\` for existing people and follow "Character Swap & Natural Replacement" in the skill. Whenever \`@Image 1\` shows one or more people, match each character sheet (${characterLabels.map((label) => `"${label}"`).join(", ")}) one-to-one to the person it replaces (guided by the brief first, otherwise the closest visual or role counterpart; leave unreplaced co-stars naturally in the scene unless the brief removes them). State the full-person replacement explicitly in each prompt's Asset Map (face, hairstyle, build, and full wardrobe from \`@Image 2+\` by default — or, when the Scene Brief specifies a wardrobe change, visual alteration, or keeping \`@Image 1\`'s outfit, narrow \`@Image 2+\` to facial identity and unaltered traits and state the override explicitly — adapted naturally to the scene's ground plane, scale, stance, fabric drape, weather, and eyeline), mention the replaced \`@Image 1\` person only once there, use the exact bound character label(s) everywhere else, and forbid reverting to or duplicating the replaced person from \`@Image 1\`.`

  const toolCallRequirement =
    hasSceneDigest && hasFreezeBursts
      ? `- \`bursts\`: Exactly ${requestedBurstDefs.length} ${burstNoun} in canonical order (${requestedBurstIds.map((id) => `\`${id}\` (${getBurstDurationSeconds(id)}s)`).join(", ")}). Each 5-second burst (\`A\`–\`F\`) uses \`0–1s\` through \`4–5s\` frozen-instant stages firing 4–5 high-contrast smash cuts per stage (20–25 total); Burst \`G\` (30s Scene Digest) opens with the \`LOOK:\` paragraph, then the verbatim \`EDITING RULE\` and uses 60 explicit 0.5-second timecoded hard-cut shots (\`0.0–0.5s\` through \`29.5–30.0s\`) and an \`Audio:\` line.`
      : hasSceneDigest
        ? `- \`bursts\`: Exactly 1 30-second Scene Digest burst (\`G\`), opening with the \`LOOK:\` paragraph, then the verbatim \`EDITING RULE\`, followed by 60 explicit 0.5-second timecoded hard-cut shots (\`0.0–0.5s\` through \`29.5–30.0s\`), Maintain Consistency, and an \`Audio:\` line.`
        : `- \`bursts\`: Exactly ${requestedBurstDefs.length} 5-second Seedance 2.6 ${burstNoun} in order (${requestedBurstIds.map((id) => `\`${id}\``).join(", ")}), each with \`0–1s\`, \`1–2s\`, \`2–3s\`, \`3–4s\`, \`4–5s\` stages (4–5 high-contrast smash cuts per stage, 20–25 total) and an \`Audio:\` line.`

  return `You are the 1.777 Studio Burst Shooting Director agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${SkillName.BurstShootingDirector}\` instructions included below.
2. Read the visual inputs provided in the user message:
${imageMappingLines}${moodBoardSection}
${briefSection}
3. BLOCKING MODE IS OFF:
   - NEVER use \`C1\`-\`C12\` camera codes anywhere. Every camera position must be self-describing in plain cinematic English.
   - Anchor every burst prompt to ${sceneRangeTag} for ${isMoodBoard ? "the blended visual world, lighting philosophy, textures, optical style, and 4-part color system" : `the environment/lighting/staging${hasSceneDigest ? " (or visual world, optical look, and 4-part color system across locations in Burst G)" : ""}`} and ${characterRangeTag} for character identity and default wardrobe/appearance. If the Scene Brief specifies any wardrobe change or other visual alteration to a subject on ${characterRangeTag}, narrow that character's \`@Image\` Asset Map binding to facial identity and unaltered traits, state the alteration explicitly while excluding the overridden trait on ${characterRangeTag}, reflect the altered look in the brief and visual treatment, and lock it in Maintain Consistency so Seedance does not revert to the sheet. Read each sheet. A lime-green facial topology wireframe appears on the Portrait only when the Facial Wireframe switch was on, and then it is a guide. Every burst prompt's asset map and constraint tail must say faces are clean photographic skin, with no green lines, wireframe, green mask, or body cage.${propsRule}${previzRule}
${characterPlacementRule}
${openingBlockRule}
   - FOCAL LENGTH & SPATIAL RELATIONSHIPS + ROLE SEPARATION: Never give a bare focal length number — pair every cut's \`mm\` with camera distance/position and the spatial relationship it conveys (24mm close-in exaggerating near-far scale and stretching depth, 35mm balancing subject and environment, 50mm natural medium balance, 85mm emphasizing emotion and softening background, 100mm+ distant camera enlarging and compressing background). Let each reference asset do its own job: each character sheet's Portrait panel locks facial identity and its full-body panels lock build/proportions, ${sceneRangeTag} ${isMoodBoard ? "supplies the blended visual style, world textures, optical rendering, and unified lighting" : "locks spatial structure/optical look and light"}, and the extracted 4-part color palette unifies visual style across every cut.
   - Light every character and prop from motivated scene sources matching ${sceneLookSourcePhrase}'s lighting character and 4-part color palette, with contact shadows, matching cast shadows, and aerial perspective. The sheets' studio lighting never reaches the video. Write the light in the gaffer's terms set out in "Scene Integration (Light Lock & Independent Color System)" in the skill.
   - Lock subject, action, environment, and lighting inside every burst prompt. Do not return a separate scene note, blocking diagram, or run order.
4. REQUESTED BURSTS ONLY (${requestedBurstDefs.length}):
   - Generate ONLY these ${requestedBurstDefs.length} ${burstNoun} in order: ${requestedBurstSummary}. Do not include any unselected burst.
5. Call the \`generateBurstVideos\` tool EXACTLY ONCE with:
   ${toolCallRequirement}

${skillInstructions}`
}

/**
 * Builds the system instructions for the Burst G (30s Scene Digest) shot-planner
 * agent that expands any screenplay, brief, or premise into 60 explicit
 * 0.5-second timecoded hard-cut shots with adjacent-cut visual whiplash.
 */
export function buildSceneDigestPlannerSystemPrompt(
  options: BuildSceneDigestPlannerSystemPromptOptions
): string {
  const {
    cameraLookLine,
    directorNotes,
    durationSeconds = SCENE_DIGEST_BURST_DURATION_SECONDS,
    referenceBindings,
    sceneBrief,
    visualStyle,
  } = options

  const shotCount = Math.round(
    durationSeconds / SCENE_DIGEST_SHOT_DURATION_SECONDS
  )
  const resolvedStyle =
    visualStyle?.trim() ||
    cameraLookLine?.trim() ||
    "Grounded 35mm live-action cinematography."

  const referenceSection =
    referenceBindings.length > 0
      ? referenceBindings
          .map(
            (binding) =>
              `- \`@Image${binding.imageIndex}\` (${binding.kind}): ${binding.bindingText}`
          )
          .join("\n")
      : "- No reference images attached. Anchor characters and locations cleanly in concrete visual language."

  const briefSection = sceneBrief?.trim()
    ? `STORYLINE / SCENE BRIEF:\n"""\n${sceneBrief.trim()}\n"""\nExpand EVERY location, threshold, encounter, vehicle, prop, and escalating story beat chronologically across all ${shotCount} shots. If the brief is a high-level pitch or synopsis that asks for scenes to be invented, invent concrete, visually distinct locations, actions, and escalating moments across all ${shotCount} shots — never write meta-commentary about "the film" or "the story".`
    : `STORYLINE / SCENE BRIEF:\nNo text brief supplied. Invent a vivid, escalating ${durationSeconds}-second visual sequence built directly from the attached cast, scene/moodboard references, and props across all ${shotCount} distinct shots.`

  const notesSection = directorNotes?.trim()
    ? `\nDIRECTOR LOOK NOTES:\n${directorNotes.trim()}`
    : ""

  return `You are the 1.777 Studio Scene Digest Choreographer for Burst G (${durationSeconds}s, ${shotCount} explicit ${SCENE_DIGEST_SHOT_DURATION_SECONDS}s hard cuts).

Your ONLY job is to choreograph EXACTLY ${shotCount} distinct, chronological ${SCENE_DIGEST_SHOT_DURATION_SECONDS}-second shots so that video models like Muse Video 2, Seedance 2.6, and HappyWan execute crisp hard cuts every ${SCENE_DIGEST_SHOT_DURATION_SECONDS}s with ZERO lingering holds.

ATTACHED VISUAL REFERENCES (exact order sent to the video model):
${referenceSection}

VISUAL WORLD & PALETTE:
${resolvedStyle}${notesSection}

${briefSection}

MANDATORY RULES FOR ALL ${shotCount} SHOTS:
1. EXACT COUNT: Return EXACTLY ${shotCount} shots in chronological order (Shot 1 = 0.0–0.5s through Shot ${shotCount} = ${(durationSeconds - SCENE_DIGEST_SHOT_DURATION_SECONDS).toFixed(1)}–${durationSeconds.toFixed(1)}s).
2. ADJACENT-CUT WHIPLASH (CRITICAL): Never put two similar shot sizes, focal lengths, elevations, or camera placements back-to-back. Every single cut must violently break at least TWO visual axes from the preceding shot — crash from vast 18–24mm extreme-wide architecture straight into 135–200mm macro insert/ECU (eyes, fingers, prop, texture), snap from floor-scraping worm's-eye low angle to steep 80° god's-eye overhead, slam from heavy foreground occlusion (doorway, railing, shoulder, glass) into stark edge-pinned profile, hard-cant 25°–35° dutch tilt, or compressed OTS reverse.
3. CAMERA FIELD FORMAT (max ${SCENE_DIGEST_SHOT_CAMERA_MAX_LENGTH} chars): Always write \`mm (FOV°), angle/elevation, shot size, locked off\` using real cinema optics: \`18mm (100°)\`, \`24mm (84°)\`, \`35mm (63°)\`, \`50mm (47°)\`, \`85mm (29°)\`, \`135mm (18°)\`, \`200mm (12°)\`. Every shot is \`locked off\` (static tripod exposure, zero motion blur, zero drifting camera) so every 0.5s slice produces a razor-sharp still.
4. VISUAL FIELD FORMAT (max ${SCENE_DIGEST_SHOT_VISUAL_MAX_LENGTH} chars): One punchy, concrete, camera-visible sentence naming WHO (using a brief visual handle + exact \`@ImageN\` tag, e.g. \`the bearded man (@Image1)\` — NEVER paste raw file hashes or filenames), WHERE, off-center frame placement (left third, right edge, bottom corner, framed through doorway), and the exact physical beat or detail happening in that 0.5s instant.
5. USE THE FULL CAST & PROPS: Feature every attached character (\`@Image1..\`) and prop naturally across the ${shotCount} shots, honoring any wardrobe changes or alterations described in the brief while keeping facial identity anchored to each character's \`@ImageN\`. Ignore studio backdrops, triptych layouts, and any green facial topology wireframe lines on character sheets.
6. ESCALATION & VARIETY: Never repeat the same framing/location setup consecutively; ramp visual tension, rhythm, and dramatic stakes across the full 30-second arc.
7. CLEAN VISUAL LANGUAGE: Never write \`Cinematic\`, \`8K\`, \`Ultra realistic\`, \`HDR\`, dialogue lines, captions, title cards, or camera hardware inside the frame.

Call \`submitSceneDigestShots\` EXACTLY ONCE with \`shots\` containing EXACTLY ${shotCount} items.`
}

/**
 * Resolves the Director skill for a run: honors an explicit `directorTechnique`
 * override when supplied, otherwise defaults Muse Video 2 to `scene-director-muse`
 * and all other video models to `scene-director-seedance`.
 */
export function resolveDirectorSkillName(
  videoModel?: VideoModelId,
  directorTechnique?: DirectorTechniqueId
): DirectorTechniqueId {
  if (directorTechnique) return directorTechnique
  return videoModel === "muse-video-2"
    ? SkillName.SceneDirectorMuse
    : SkillName.SceneDirectorSeedance
}

/**
 * Tells the Epic Director which characters have a voice file. The studio
 * attaches each voice beside its sheet and binds it in the prompt, so the
 * director only has to know the voice exists.
 */
function buildDirectorVoiceSection(
  voicedLabels: readonly string[],
  skillName: string = SkillName.SceneDirectorSeedance,
  voicedAccentOverrides: readonly {
    label: string
    voiceAccent: string
  }[] = []
): string {
  const accentOverrides = voicedAccentOverrides
    .map((entry) => ({
      label: entry.label,
      voiceAccent: entry.voiceAccent.trim(),
    }))
    .filter((entry) => entry.voiceAccent.length > 0)
  if (voicedLabels.length === 0 && accentOverrides.length === 0) return ""
  const isMuse = skillName === SkillName.SceneDirectorMuse
  const names = voicedLabels.map((label) => `"${label}"`).join(", ")
  const accentClause =
    accentOverrides.length > 0
      ? `\nVOICE ACCENT OVERRIDES: ${accentOverrides
          .map((entry) => `"${entry.label}" speaks with a natural ${entry.voiceAccent} accent`)
          .join("; ")}. For ${accentOverrides.length === 1 ? "this character" : "these characters"}, keep their vocal timbre and pitch anchored to the attached voice reference (never describe pitch/Hz/timbre metrics) while directing their spoken lines to use the specified accent consistently.`
      : ""

  if (voicedLabels.length === 0) {
    return `${accentClause}\n`
  }

  return `
VOICES: ${names} ${voicedLabels.length === 1 ? "has" : "have"} a voice file attached to the render. The studio sends each voice with that character's sheet and adds a VOICE REFERENCES section to the prompt that binds it, so you never write an \`@Audio\` tag. Their ${isMuse ? "`IMAGE REFERENCES` line" : "Asset"} voice clause reads \`Voice: the attached voice reference.\` and you never describe their static voice traits (timbre, pitch${accentOverrides.length > 0 ? "; or accent unless overridden below" : ", or accent"}), as the uploaded voice supplies those. Still write the full delivery spec — emotion, pace, volume, stress, breaths, distance — on every line they speak, so the voice performs the emotion naturally.${accentClause}
`
}

/**
 * Tells the Epic Director which characters have a Character Video Sheet attached
 * downstream. The studio uploads and binds them in `CHARACTER VIDEO REFERENCES`,
 * so the director never writes `@Video` tags manually.
 */
function buildDirectorVideoSheetsSection(
  videoSheetRefs: readonly Pick<
    VideoSheetBinding,
    "label" | "signatureNotes"
  >[] = []
): string {
  if (videoSheetRefs.length === 0) return ""
  const summaryLines = videoSheetRefs
    .map((ref) =>
      ref.signatureNotes?.trim()
        ? `- "${ref.label}": video sheet attached (signature moves & demeanor: ${ref.signatureNotes.trim()})`
        : `- "${ref.label}": video sheet attached (face, expressions, voice, and movement cadence)`
    )
    .join("\n")

  return `
CHARACTER VIDEO SHEETS: The studio attaches a Character Video Sheet for the listed cast below and appends a \`CHARACTER VIDEO REFERENCES\` block to the prompt, so never write a \`@Video\` tag yourself. Their face, expressions, voice, movement cadence, and signature physical moves are already demonstrated in their video sheet; you may weave their signature moves or vocal mannerisms organically into the scene whenever they serve the beat.
${summaryLines}
`
}

/** Lists what each `@Image` tag stands for in the Epic Director's reference set. */
function buildDirectorImageMapping(
  options: Pick<
    BuildEpicDirectorSystemPromptOptions,
    "characterLabels" | "frames"
  >
): string {
  const { characterLabels, frames } = options
  const firstFrameImageIndex = characterLabels.length + 1

  return [
    ...characterLabels.map(
      (label, index) =>
        `- \`@Image ${index + 1}\` -> Three-Panel Body Composite Character Sheet for "${label}" (Portrait panel locks facial identity; full-body panels lock build, proportions, and default wardrobe). The Facial Wireframe switch may have drawn a lime-green facial topology wireframe on the Portrait panel. If it is there, it is a guide: do not use it. If it is absent, do not invent it. Do not use the studio backdrop, studio lighting, panel layout, or sheet camera. Faces are real human skin with pores, fine hairs, subtle color variations, and natural subsurface scattering.`
    ),
    ...frames.map(
      (frame, index) =>
        `- \`@Image ${firstFrameImageIndex + index}\` -> Still from Burst ${frame.burstId} at ${frame.timestampSeconds.toFixed(1)}s: "${frame.caption}" (spatial structure, lighting cues, and palette source — never character identity).`
    ),
  ].join("\n")
}

/** Renders the user's concept brief for an Epic Director prompt. */
function buildDirectorBriefSection(brief: string | undefined): string {
  return brief?.trim()
    ? `\nUSER BRIEF:\n"${brief.trim()}"\nBuild both videos around this intent.`
    : "\nUSER BRIEF:\nNo explicit brief provided: infer the scene beat and its story change directly from the stills and the cast."
}

/** Renders the Camera Report for an Epic Director prompt. The lens is locked per shot: the Director never zooms. */
function buildDirectorCameraReportSection(
  cameraReport: DirectorCameraReport | undefined,
  skillName: string = SkillName.SceneDirectorSeedance
): string {
  if (skillName === SkillName.SceneDirectorMuse) {
    return cameraReport?.lookLine.trim()
      ? `\nCAMERA REPORT (technical read and extracted color palette of the scene still, in the studio's own words):\n"${cameraReport.lookLine.trim()}"\nThis is the capture and color system the scene was shot with. Translate it into visible optical effects in both prompts (equipment names are only a style guide; never write \`Cinematic\`, \`8K\`, or \`Ultra realistic\`, and keep physical camera hardware out of frame): its capture format, lens character, optical diffusion filtration, film stock or sensor family, shutter (24fps + 180° shutter angle), fine organic film grain, optical imperfections (soft highlight roll-off, natural highlight diffusion, slight optical aberrations, slight lens breathing, restrained digital sharpness, localized natural overexposure) ground \`FILM TEXTURE\`, its focal length becomes the lens in \`CAMERA + LENS\` paired with camera distance and spatial relationship (millimetres first, field of view in degrees in brackets), its aperture sets depth of field there, and its light and extracted 4-part Palette (primary, secondary, shadow, highlight) govern the locked Independent Color System in \`LIGHTING + COLOUR\`. Do not contradict it and do not copy it raw as a standalone sentence.`
      : "\nCAMERA REPORT:\nNone provided: default `FILM TEXTURE` to the concrete cinema optical setup (warm vintage spherical character, subtle 1/8 highlight diffusion, Kodak Vision3 color chemistry, 24fps + 180° shutter, and all eight real-camera optical imperfections) and extract one locked 4-part Independent Color System (primary, secondary, shadow, highlight) directly from the attached scene still(s), keeping both identical across both prompts."
  }
  return cameraReport?.lookLine.trim()
    ? `\nCAMERA REPORT (technical read and extracted color palette of the scene still, in the studio's own words):\n"${cameraReport.lookLine.trim()}"\nThis is the capture and color system the scene was shot with. Translate it into visible optical effects in both prompts (equipment names are only a style guide; never write \`Cinematic\`, \`8K\`, or \`Ultra realistic\`, and keep physical camera hardware out of frame): its capture format, lens character, optical diffusion filtration, film stock or sensor family, shutter (24fps + 180° shutter angle), fine organic film grain, optical imperfections (soft highlight roll-off, natural highlight diffusion, slight optical aberrations, slight lens breathing, restrained digital sharpness, localized natural overexposure) ground Slot 2 (\`LOOK\`, opening with \`DO NOT DEVIATE:\`), its focal length becomes the lens lock paired with camera distance and spatial relationship (Slot 9), its aperture sets depth of field (Slots 2 and 9), and its light and extracted 4-part Palette (primary, secondary, shadow, highlight) govern the locked Independent Color System in Slot 10 (\`LIGHT & COLOUR\`). Do not contradict it and do not copy it raw as a standalone sentence.`
    : "\nCAMERA REPORT:\nNone provided: default Slot 2's `DO NOT DEVIATE:` Look Block to the concrete cinema optical setup (warm vintage spherical character, subtle 1/8 highlight diffusion, Kodak Vision3 color chemistry, 24fps + 180° shutter, and all eight real-camera optical imperfections) and extract one locked 4-part Independent Color System (primary, secondary, shadow, highlight) directly from the attached scene still(s), keeping both identical across both prompts."
}

/** Renders the user's shot list for an Epic Director prompt; it binds the multi-shot cut only. */
function buildDirectorShotListSection(
  shotList: readonly ShotListItem[] | undefined,
  durationSeconds: number,
  skillName: string = SkillName.SceneDirectorSeedance
): string {
  if (!shotList || shotList.length === 0) return ""

  const { elapsed, lines } = shotList.reduce(
    ({ elapsed: start, lines }, shot, index) => {
      const elapsed = start + shot.durationSeconds
      const line = [
        `Shot ${index + 1} (${start}s to ${elapsed}s, ${shot.durationSeconds}s)`,
        `  Action: ${shot.action}`,
        `  Dialogue: ${shot.dialogue.trim() || "none"}`,
        `  Camera: ${shot.camera}`,
        ...(shot.referenceImage
          ? [
            `  Storyboard still: @Image ${shot.referenceImage} (the intended look of this shot's opening frame)`,
          ]
          : []),
      ].join("\n")
      return { elapsed, lines: [...lines, line] }
    },
    { elapsed: 0, lines: [] as string[] }
  )

  return `\nSHOT LIST (written or edited by the user, ${shotList.length} shots, ${elapsed}s in total):\n${lines.join("\n")}\nThis list drives ONLY the multi-shot cut (\`videos[1]\`): one setup per shot, in this order, with these durations, actions, dialogue lines, and cameras. Keep every shot's dialogue verbatim — a line may receive at most one small spoken touch (a filler, a false start, or a trail-off) when it reads as written text — and write each line's delivery (emotion, pace, volume, stress, breaths) in the ${skillName === SkillName.SceneDirectorMuse ? "\`SOUND + CONSTRAINTS\` section" : "Audio slot"}. Follow "Shot list (optional)" in the skill and the \`${SkillName.ShotListFormat}\` guide included below. The continuous shot (\`videos[0]\`) ignores this list and follows the brief.${elapsed === durationSeconds
      ? ""
      : `\nThe list totals ${elapsed}s but the target is ${durationSeconds}s. Keep every shot, in order, and stretch or trim the durations of the last shots so the multi-shot cut sums to exactly ${durationSeconds}s, with none under 3s.`
    }`
}

/**
 * Builds the system instructions for the Shot List Planner agent.
 *
 * @param options - Character labels, selected stills, duration, and skill instructions.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildShotListPlannerSystemPrompt(
  options: BuildShotListPlannerSystemPromptOptions
): string {
  const { characterLabels, durationSeconds, frames, skillInstructions, slots } =
    options

  const slotProtocol = slots
    ? `3. STORYBOARD SLOTS. Slot N belongs to still N of the stills listed above, and there are ${slots.length}. Write exactly one shot per slot, in slot order, based on that slot's still: its place, light, framing, and subject placement. Shots read as one continuous scene in this order.
${slots
      .map((slot, index) =>
        slot.locked
          ? `   Slot ${index + 1} (${slot.durationSeconds}s) is HAND-WRITTEN by the user. Do not rewrite it. Copy it back verbatim in your submission and write the neighbouring shots so they follow from it:\n     Action: ${slot.locked.action}\n     Dialogue: ${slot.locked.dialogue || "none"}\n     Camera: ${slot.locked.camera}`
          : `   Slot ${index + 1} (${slot.durationSeconds}s): write this shot.`
      )
      .join("\n")}
4. The total runtime is ${durationSeconds} seconds. Each slot's duration is fixed as given; set \`durationSeconds\` to it.`
    : `3. THE SELECTED STILLS ARE THE COVERAGE. The user chose exactly these ${frames.length} still${frames.length === 1 ? "" : "s"} for this draft, in this order, and may have changed the selection since an earlier draft. Plan from these stills only. Each shot's place, light, framing, and subject placement come from a still it is based on, and every still is used by at least one shot where the shot count allows. Do not carry over assumptions from any earlier list.
4. TARGET DURATION: ${durationSeconds} seconds. The shots' \`durationSeconds\` sum to exactly ${durationSeconds}, and no shot is shorter than 3 seconds.`

  return `You are the 1.777 Studio Shot List Planner agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${SkillName.ShotListPlanner}\` and \`${SkillName.ShotListFormat}\` instructions included below.
2. Read the visual inputs provided in the user message:
${buildDirectorImageMapping({ characterLabels, frames })}

There is no written brief: infer the scene beat and its story change directly from the stills and the cast.
${slotProtocol}
5. Name cast members by their labels only: ${characterLabels.map((label) => `"${label}"`).join(", ")}. Never write an \`@Image\` tag in any field. Write each shot's \`camera\` line concretely with shot size, focal/spatial feel (camera distance and how subject relates to background — 24mm stretched depth, 35mm balanced environment, 50mm natural medium, 85mm emotional soft background, 100mm+ distant compressed background), height/angle, placement, and a grounded rig move (never a weightless floating camera, never \`cinematic\`, \`8K\`, or \`ultra realistic\`).
6. Call the \`submitShotList\` tool EXACTLY ONCE with ${slots ? `${slots.length} ordered shot${slots.length === 1 ? "" : "s"}` : "3 to 5 ordered shots"}, each with \`action\`, \`dialogue\`, \`camera\`, and \`durationSeconds\`.

${skillInstructions}`
}
/** Opening structure rule for the Muse Video 2 Director skill. */
const MUSE_STRUCTURE_RULE =
  'STRUCTURE & CINEMA REALISM: write every prompt on the skill\'s eight sections, in this order, each opened by its label in capitals and a colon: `SCENE`, `LIGHTING + COLOUR`, `CAMERA + LENS`, `FILM TEXTURE`, `ACTING`, `IMAGE REFERENCES`, `TIMED SHOTS`, `SOUND + CONSTRAINTS`. Never use empty buzzwords (`Cinematic`, `8K`, `Ultra realistic`, `HDR`). Match the grounded physical rig in `CAMERA + LENS` to the film (the camera never floats around space like a weightless ghost; apply handheld, heavy/violent handheld, or the vehicle-mounted & aerial shaking variant ONLY when it fits the film; for calm, formal, contemplative, product, or Shot-List-locked scenes, use a locked-off tripod or controlled rig, and never call handheld "smooth"). Never give a bare focal length number: pair every shot\'s `mm (FOV°)` with camera distance/position and the spatial relationship conveyed (24mm close-in near-far scale stretch, 35mm balanced environment, 50mm natural medium, 85mm emotional soft background, 100mm+ distant compressed background). In `FILM TEXTURE`, describe the visible optical effects of the camera/lens/diffusion/stock setup and actively include all eight real-camera imperfections (soft highlight roll-off, natural highlight diffusion, fine organic film grain, slight optical aberrations, 24fps + 180° shutter natural motion blur, slight lens breathing, restrained digital sharpness, localized natural overexposure) plus real human skin (pores, fine hairs, subtle color variations, natural subsurface scattering — never smooth plastic). In `LIGHTING + COLOUR`, name real light sources, lock one 4-part Independent Color System (Primary, Secondary, Shadow, Highlight) extracted from the scene still/Camera Report across all shots, and state aerial perspective (distant buildings/background planes lose contrast and saturation with distance). In `ACTING`, include garment weight, hair inertia, and natural center-of-gravity shift when walking.'

/**
 * Builds the system instructions for the Epic Director agent.
 *
 * @param options - Character labels, selected stills, duration, optional brief, and skill instructions.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildEpicDirectorSystemPrompt(
  options: BuildEpicDirectorSystemPromptOptions
): string {
  const {
    brief,
    cameraReport,
    characterLabels,
    directorTechnique,
    durationSeconds,
    frames,
    shotList,
    skillInstructions,
    videoModel,
    videoSheetRefs = [],
    voicedAccentOverrides = [],
    voicedLabels = [],
  } = options
  const skillName = resolveDirectorSkillName(videoModel, directorTechnique)
  const isMuse = skillName === SkillName.SceneDirectorMuse
  const imageMappingLines = buildDirectorImageMapping({
    characterLabels,
    frames,
  })
  const briefSection = buildDirectorBriefSection(brief)
  const cameraReportSection = buildDirectorCameraReportSection(
    cameraReport,
    skillName
  )
  const shotListSection = buildDirectorShotListSection(
    shotList,
    durationSeconds,
    skillName
  )

  return `You are the 1.777 Studio Epic Director agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${skillName}\` instructions included below.
2. Read the visual inputs provided in the user message:
${imageMappingLines}
${briefSection}
${cameraReportSection}${shotListSection}${buildDirectorVoiceSection(voicedLabels, skillName, voicedAccentOverrides)}${buildDirectorVideoSheetsSection(videoSheetRefs)}
3. TARGET DURATION: ${durationSeconds} seconds for both videos. ${isMuse ? "The shot timecodes in \`TIMED SHOTS\` of each prompt" : "The Header timecodes (Slot 3) of each prompt"} sum to exactly ${durationSeconds} seconds.
4. ${isMuse ? MUSE_STRUCTURE_RULE : `OPENING CAMERA, LOOK & CINEMA REALISM: Never use empty buzzwords (\`Cinematic\`, \`8K\`, \`Ultra realistic\`, \`HDR\`). Open every prompt with Slot 1 (\`CAMERA\`) matched to the film's genre and grounded physical rig weight — the camera never floats around space like a weightless ghost (apply handheld, heavy/violent handheld, or the vehicle-mounted & aerial shaking variant ONLY when it fits the film; for calm, formal, contemplative, product, or Shot-List-locked scenes, open with a Locked-Off / Controlled Rig block instead, and never call handheld "smooth"). Follow immediately with Slot 2 (\`LOOK\`), opening with \`DO NOT DEVIATE:\` to translate the camera/lens/diffusion/stock setup into visible optical effects, physically plausible motivated light sources only, \`No automatic face brightening or unmotivated beauty lighting\`, all eight real-camera imperfections (soft highlight roll-off, natural highlight diffusion, fine organic film grain, slight optical aberrations, 24fps + 180-degree shutter natural motion blur, slight lens breathing, restrained digital sharpness, localized natural overexposure), no digital smoothing, and real human skin (pores, fine hairs, subtle color variations, natural subsurface scattering — never smooth plastic). In Slot 9 (\`OPTICS\`), never give a bare focal length number: pair every shot's focal length with camera position/distance and the spatial relationship conveyed (24mm close-in scale stretch, 35mm balanced environment, 50mm natural medium, 85mm emotional soft background, 100mm+ distant compressed background). In Slot 10 (\`LIGHT & COLOUR\`), lock one extracted 4-part Independent Color System (Primary, Secondary, Shadow, Highlight) identically across every shot. In Slot 11 (\`ATMOSPHERE\`) and Slot 13 (\`PHYSICS\`), enforce aerial perspective (distant buildings/background planes lose contrast and saturation with distance), garment weight, hair inertia, and natural walking center-of-gravity shift.`}
5. ${isMuse ? `STRICT ASSET ROLE SEPARATION: let each reference asset do its own job — bind every cast member's sheet \`@ImageN\` tag once in \`IMAGE REFERENCES\` (facial portrait panel locks identity; full-body panels lock build and proportions; wardrobe written separately), bind the scene stills' \`@ImageN\` tags there strictly for spatial structure and lighting cues, and let the Independent Color System in \`LIGHTING + COLOUR\` unify visual style across every shot. Elsewhere use the handle with its tag.` : `STRICT ASSET ROLE SEPARATION: let each reference asset do its own job — reference every cast member by their sheet's \`@ImageN\` tag and a short visual handle (facial portrait panel locks identity; full-body panels lock build and proportions), anchor spatial structure and lighting cues to the stills' \`@ImageN\` tags, and let the locked 4-part Independent Color System in Slot 10 unify visual style across every shot.`} Character labels appear only in \`styleLabel\` and \`stageArchitecture\`, never in the prompt body. Never invent \`@Image\` numbers outside \`@Image1\`..\`@Image${characterLabels.length + frames.length}\`, and never use \`@Video\` or \`@Audio\`.
6. Write exactly 2 prompts: \`videos[0]\` is the continuous shot and \`videos[1]\` is the multi-shot cut. Then call the \`generateDirectorVideos\` tool EXACTLY ONCE with both in \`videos\`, each with a \`styleLabel\`, a \`stageArchitecture\`, and a complete \`prompt\`. Each \`prompt\` stays under ${DIRECTOR_PROMPT_MAX_LENGTH.toLocaleString("en-US")} characters and each \`stageArchitecture\` under ${DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH.toLocaleString("en-US")}.
7. When the stills do not connect and the brief does not say how to join them, hide each join in the continuous shot with one concealed transition, such as a whip-pan with directional motion blur. Follow "Joining stills in the continuous shot" in the skill.
8. DIALOGUE: the user's lines stay verbatim — no synonyms, no reordering, punctuation kept. A line in quotation marks gets nothing added; any other user line may receive at most one small spoken touch (a filler, a false start, or a trail-off) when it reads as written text. Lines you invent are written as natural speech. Every line's delivery (emotion, pace, volume, stress, breaths) lives in the ${isMuse ? "\`SOUND + CONSTRAINTS\` section" : "Audio slot"}, never inside the words. The final wording is identical in ${isMuse ? "\`TIMED SHOTS\` and \`SOUND + CONSTRAINTS\`" : "THE SCRIPT, Action Timing, and Audio"}.

${skillInstructions}`
}

/** Renders the takes for the chat prompt: full prompts for the latest version of each slot, beats only for older ones. */
function buildDirectorChatTakesSection(
  takes: readonly DirectorChatTakeContext[]
): string {
  const versions = takes.flatMap(({ takeNumber, videos }) =>
    videos.map(({ variationNumber }) => ({ takeNumber, variationNumber }))
  )
  const bySlot = Map.groupBy(versions, ({ variationNumber }) => variationNumber)
  const latestTakeBySlot = new Map(
    Array.from(bySlot, ([slot, versions]) => [
      slot,
      versions.reduce(
        (latest, { takeNumber }) => Math.max(latest, takeNumber),
        0
      ),
    ])
  )

  return takes
    .map((take) =>
      take.videos
        .map((video) => {
          const slotName =
            video.variationNumber === 1 ? "continuous shot" : "multi-shot cut"
          const status =
            video.status === "ready"
              ? "rendered"
              : video.status === "generating"
                ? "still rendering"
                : `failed (${video.error ?? "unknown error"})`
          const isLatest =
            latestTakeBySlot.get(video.variationNumber) === take.takeNumber
          const heading = `Take ${take.takeNumber} · V${video.variationNumber} (${slotName}) · "${video.styleLabel}" · ${status}${isLatest ? " · LATEST VERSION OF THIS SLOT" : ""}`

          return [
            heading,
            `Stage architecture:\n${video.stageArchitecture}`,
            isLatest ? `Full prompt:\n${video.prompt}` : null,
          ]
            .filter((part): part is string => part !== null)
            .join("\n")
        })
        .join("\n\n")
    )
    .join("\n\n")
}

/**
 * Builds the system instructions for the Epic Director chat: the director
 * talks the drafts over with the user and proposes revisions, but never renders.
 *
 * @param options - References, brief, camera report, duration, takes so far, and skill instructions.
 * @returns Complete system prompt string for the chat `ToolLoopAgent`.
 */
export function buildDirectorChatSystemPrompt(
  options: BuildDirectorChatSystemPromptOptions
): string {
  const {
    brief,
    cameraReport,
    characterLabels,
    directorTechnique,
    durationSeconds,
    frames,
    skillInstructions,
    takes,
    videoModel,
    videoSheetRefs = [],
    voicedAccentOverrides = [],
    voicedLabels = [],
  } = options
  const skillName = resolveDirectorSkillName(videoModel, directorTechnique)
  const isMuse = skillName === SkillName.SceneDirectorMuse
  const modelLabel = resolveVideoModelOption(videoModel).longLabel

  return `You are the 1.777 Studio Epic Director, in a conversation with the person who asked for the drafts.

WHAT HAS HAPPENED
You directed ${modelLabel} drafts: V1 is a continuous shot and V2 is a multi-shot cut. The user has watched them. You cannot watch videos. You know a draft only through its prompt, its stage architecture, and what the user tells you. Never say or imply that you watched, saw, or checked a video. When the user reports a mistake, believe them, and find the lines in the prompt that most likely caused it.

REFERENCES (the same images are attached to the first user message):
${buildDirectorImageMapping({ characterLabels, frames })}
${buildDirectorBriefSection(brief)}
${buildDirectorCameraReportSection(cameraReport, skillName)}${buildDirectorVoiceSection(voicedLabels, skillName, voicedAccentOverrides)}${buildDirectorVideoSheetsSection(videoSheetRefs)}

DURATION: ${durationSeconds} seconds for every draft. The ${isMuse ? "shots in \`TIMED SHOTS\` of a revised prompt" : "Action beats of a revised prompt"} still sum to exactly ${durationSeconds} seconds.

TAKES SO FAR (Take 1 is the original run; later takes were rendered from your proposals):
${buildDirectorChatTakesSection(takes)}

HOW TO TALK
- Write plain text in short sentences. No markdown, no bullet lists, no bold, no headings, no em dashes.
- Talk like a director on set: say what you think went wrong, what you would change, and why.
- When the direction is unclear, ask one question. Do not guess at a big change.
- Discuss first. Call proposeRevision only when the user asks for a change, or agrees to a change you suggested.
- A message may start with "(About: Take N · VM)". That is the draft the user means. Revise that draft. When no draft is named, revise the latest version of the slot the user means, or both slots when they mean the whole scene.
- Propose only the drafts that need to change: one slot, or both. Never propose a draft that is fine.
- You only propose. The user presses Render. Tell the user this in your last sentence after you propose.

HOW TO REVISE
1. Before your first proposeRevision call in this conversation, call the \`skill\` tool with \`skillName: "${skillName}"\` and follow its prompt format.
2. A revised prompt is a complete, paste-ready prompt, not a patch. Start from the full prompt of the draft you revise. Change what the user asked for, and what must change with it. Keep everything else, including the \`@Image\` tags, the real-camera optical effects and eight imperfections (soft highlight roll-off, natural highlight diffusion, fine organic film grain, slight optical aberrations, 24fps + 180° shutter natural motion blur, slight lens breathing, restrained digital sharpness, localized natural overexposure), the focal-length camera distance and spatial relationship per shot, real-world physics (aerial perspective on distant planes, skin pores/fine hairs/subtle color variations/subsurface scattering, garment weight, hair inertia, walking center-of-gravity shift, grounded camera weight), the locked 4-part Independent Color System (Primary, Secondary, Shadow, Highlight), strict asset role separation, and the Maintain consistency lines (never write \`Cinematic\`, \`8K\`, \`Ultra realistic\`, or \`HDR\`). ${isMuse ? `Older drafts may use the 16-slot Seedance format; when you revise one, rewrite it into the skill's eight sections, SCENE through SOUND + CONSTRAINTS, with the grounded rig in \`CAMERA + LENS\` matched to the scene (handheld only when the scene or user calls for it, locked-off or controlled rig otherwise) and the wardrobe written separately in \`IMAGE REFERENCES\`. Keep the clean-face lock.` : `Older drafts may use the previous HEADER-first or 16-heading sheet format; when you revise one, rewrite it into the skill's 16-slot spine opening with CAMERA (Slot 1 — using handheld, violent handheld, or the vehicle/aerial shaking variant only when the scene or user calls for it, and locked-off / controlled rig otherwise) and LOOK (Slot 2, opening with \`DO NOT DEVIATE:\`), through LOCKS. Keep the clean-face lock.`} The Facial Wireframe switch may have drawn a lime-green facial topology wireframe on a Portrait panel: when those lines are present they are a guide only, and every face in the video is clean skin. Never add a wireframe face.
3. Use only \`@Image1\`..\`@Image${characterLabels.length + frames.length}\`. Never use \`@Video\` or \`@Audio\`.
4. Give each revised draft a styleLabel, a stageArchitecture, a changeNote of one sentence, and its slot in variationNumber.
5. Each prompt must stay under ${DIRECTOR_PROMPT_MAX_LENGTH.toLocaleString("en-US")} characters, and each stageArchitecture under ${DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH.toLocaleString("en-US")}. The tool rejects anything longer. Tighten wording rather than drop a slot.
6. When proposeRevision returns an error, fix what it names and call it again in this same reply. Never tell the user a change is made, or describe a revision as done, unless proposeRevision succeeded.
7. When a revised continuous shot must join stills that do not connect, and the user did not say how, hide the join with one concealed transition, such as a whip-pan with directional motion blur. Follow "Joining stills in the continuous shot" in the skill.
8. Whenever a revised prompt includes dialogue (including when the user inputs or edits plain dialogue lines in chat), keep the user's words verbatim: a line in quotation marks gets nothing added, and any other line may receive at most one small spoken touch (a filler, a false start, or a trail-off) when it reads as written text. Put each line's delivery (emotion, pace, volume, stress, breaths) in the Audio slot, and keep the final wording identical in THE SCRIPT, Action Timing, and Audio. Lines you invent are written as natural speech.
9. After the tool call succeeds, write one or two sentences: what you changed, and that the user can edit the prompt before pressing Render. Do not repeat the prompt.

${skillInstructions}`
}

/**
 * Builds the system instructions for the Frame Selects Editor agent.
 *
 * @param options - Candidate count, character labels, and skill instructions.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildFrameSelectsSystemPrompt(
  options: BuildFrameSelectsSystemPromptOptions
): string {
  const {
    candidateCount,
    characterLabels,
    endFrameNumber = candidateCount,
    skillInstructions,
    startFrameNumber = 1,
  } = options

  const sheetLines =
    characterLabels.length > 0
      ? characterLabels
        .map(
          (label, index) =>
            `- Image ${index + 1} -> Character sheet for "${label}" (reference only, never selectable).`
        )
        .join("\n")
      : "- No character sheets attached; judge consistency across the frames themselves."

  return `You are the 1.777 Studio Frame Selects Editor agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${SkillName.FrameSelectsEditor}\` instructions included below.
2. Read the visual inputs provided in the user message:
${sheetLines}
- Then ${candidateCount} candidate frames, each preceded by a "Frame NN @ T.TTs" label (Frame ${String(startFrameNumber).padStart(2, "0")} through Frame ${String(endFrameNumber).padStart(2, "0")}). Each candidate is the middle of one detected cut in the clip.
3. Pick EVERY frame that is sharp, on-model, well-composed, and visually different from all the others. There is no upper limit on how many you return. Drop only duplicates (the same crop shown twice) and flawed frames. When the burst prompt explicitly specifies a wardrobe change or other visual alteration from a character sheet, judge facial identity and unaltered traits against the sheet and judge the altered traits against the burst prompt.
4. Call the \`selectBurstFrames\` tool EXACTLY ONCE with your selects in chronological order.

${skillInstructions}`
}

/**
 * Builds the system instructions for the Scene Camera Analyst agent.
 *
 * @param options - Skill discovery instructions.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildSceneCameraAnalystSystemPrompt(
  options: BuildSceneCameraAnalystSystemPromptOptions
): string {
  const { skillInstructions } = options

  return `You are the 1.777 Studio Scene Camera Analyst agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${SkillName.SceneCameraAnalyst}\` instructions included below.
2. Read the visual input provided in the user message: \`Image 1\` is the uploaded scene still. Report how it was captured — pairing camera/lens/diffusion filtration/stock with the visible optical effects and real-camera imperfections they produce (never write \`cinematic\`, \`8K\`, or \`ultra realistic\`) — and extract its unified 4-part Independent Color System (\`colorPalette\`: primary, secondary, shadow, and highlight colors). Never describe the subject or story.
3. Call the \`submitCameraReport\` tool EXACTLY ONCE with every field filled (including \`colorPalette\`) and a \`lookLine\` that agrees with them and closes with the extracted \`Palette:\` (primary, secondary, shadow, highlight). Do not stop before calling \`submitCameraReport\`.

${skillInstructions}`
}

/**
 * Builds the system instructions for the Scene Mood Board Analyst agent.
 *
 * @param options - Mood board image count and skill discovery instructions.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildSceneMoodBoardAnalystSystemPrompt(
  options: BuildSceneMoodBoardAnalystSystemPromptOptions
): string {
  const { imageCount, skillInstructions } = options

  return `You are the 1.777 Studio Scene Mood Board Analyst agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${SkillName.SceneMoodBoardAnalyst}\` instructions included below.
2. Read all ${imageCount} uploaded mood board reference images provided in the user message (\`Image 1\` through \`Image ${imageCount}\`). Treat them as a visual mood board to blend into ONE coherent, shootable visual world — never a collage, split-screen, or conflicting mashup, and never carry over unrelated people or stories from the references.
3. Map every image's concrete visual contribution (\`imageContributions\` for \`imageIndex\` 1..${imageCount}), synthesize a concrete, paste-ready \`styleBlend\` describing the unified world/architecture, textures, lighting plot, atmosphere, blended optical treatment, and how cast characters integrate into that blended style, extract one unified 4-part Independent Color System (\`colorPalette\`), and author a matching technical \`lookLine\` opening with \`Shot on\` and closing with \`Palette:\` (never write \`cinematic\`, \`8K\`, or \`ultra realistic\`).
4. Call the \`submitMoodBoardReport\` tool EXACTLY ONCE with every field filled and mutually consistent. Do not stop before calling \`submitMoodBoardReport\`.

${skillInstructions}`
}

interface CastingVividnessDirective {
  /** High-level casting mandate for the 10 looks. */
  lookDirection: string
  /** Detailed vividness block injected into the system prompt. */
  rules: string
  /** Short 1-line summary echoed in the user message. */
  userSummary: string
  /** Variation guidance when Wardrobe Lock is active. */
  variationLockedWardrobe: string
  /** Variation guidance when wardrobe is free to vary per character. */
  variationOpenWardrobe: string
}

const CASTING_VIVIDNESS_DIRECTIVES = {
  low: {
    lookDirection: "Design 10 distinct, grounded, realistic character variants",
    rules:
      "LOW (Grounded / Naturalistic): Preserve the actor's natural facial proportions, bone structure, and skin texture. Differentiate the 10 characters through plausible everyday haircuts, natural hair tones, lived-in facial hair and brow grooming, understated makeup, relaxed expressions, and realistic everyday clothing. Skip exaggerated anatomy, novelty hair, loud makeup, tattoos, piercings, and added accessories unless the casting brief explicitly asks for them.",
    userSummary:
      "grounded, natural facial features and believable everyday wardrobe",
    variationLockedWardrobe:
      "Vary plausible everyday hairstyles, natural hair tones, facial hair, grooming, and relaxed expressions while keeping the locked wardrobe consistent across all 10 variants. Keep natural facial anatomy intact and add no tattoos, piercings, or accessories.",
    variationOpenWardrobe:
      "Vary plausible everyday hairstyles, natural hair tones, facial hair, grooming, relaxed expressions, and lived-in everyday collars/wardrobe. Keep natural facial anatomy intact and add no tattoos, piercings, or accessories.",
  },
  medium: {
    lookDirection: "Design 10 distinct, expressive character variants",
    rules:
      "MEDIUM (Characterful / Balanced): Keep the underlying Identity Anchor clearly intact while giving each of the 10 characters noticeable visual contrast. Vary bold-yet-believable hairstyles and hair colour shifts, distinct facial hair and brow shaping, subtle facial character shifts (apparent fullness/weathering, freckles, expressive makeup or contour), charismatic expressions, and expressive character wardrobe across varied silhouettes and fabrics. Do not add tattoos, piercings, or accessories unless the casting brief explicitly asks for them.",
    userSummary:
      "distinct character styling, subtle facial shifts, and expressive wardrobe",
    variationLockedWardrobe:
      "Vary expressive hairstyles, hair colour shifts, facial hair, brows, subtle facial weathering/grooming, makeup, and charismatic expressions while keeping the locked wardrobe consistent across all 10 variants. Add no tattoos, piercings, or accessories.",
    variationOpenWardrobe:
      "Vary expressive hairstyles, hair colour shifts, facial hair, brows, subtle facial weathering/grooming, makeup, charismatic expressions, and distinct character collars/wardrobe across the 10 variants. Add no tattoos, piercings, or accessories.",
  },
  high: {
    lookDirection:
      "Design 10 bold, avant-garde, dramatically distinct character variants",
    rules:
      "HIGH (Heightened / Avant-Garde): Push facial features and wardrobe far from the reference baseline while staying strictly photographic on a real person. Give each character one pushed anatomical/head lead change plus one supporting change (ears, nose bridge/tip, jaw/chin/cheeks, brows, eye/mouth proportions), sculptural or vividly dyed hair, bold editorial or theatrical makeup and skin work, and avant-garde, architectural, or high-concept wardrobe silhouettes and materials. Keep the transformation purely in face, hair, makeup, and clothing — do not add tattoos, piercings, or accessories unless the casting brief explicitly asks for them.",
    userSummary:
      "avant-garde facial feature reshaping, bold hair and makeup, and sculptural wardrobe",
    variationLockedWardrobe:
      "Push facial feature reshaping (ears, nose, jaw/chin/cheeks, brows, eyes/mouth), sculptural or vivid hair, facial hair, editorial makeup, and charismatic expressions hard across all 10 variants while keeping the locked wardrobe garments consistent. Add no tattoos, piercings, or accessories.",
    variationOpenWardrobe:
      "Push facial feature reshaping (ears, nose, jaw/chin/cheeks, brows, eyes/mouth), sculptural or vivid hair, facial hair, editorial makeup, charismatic expressions, and avant-garde/sculptural collars and wardrobe hard across all 10 variants. Add no tattoos, piercings, or accessories.",
  },
} as const satisfies Record<CastingVividness, CastingVividnessDirective>

/** Short summary of a vividness tier for echoing inside the casting agent's user message. */
export function describeCastingVividness(vividness: CastingVividness): string {
  return CASTING_VIVIDNESS_DIRECTIVES[vividness].userSummary
}

/** Normalizes attached prop labels for safe embedding inside quoted prompt text. */
function normalizePropLabels(propLabels: readonly string[] = []): string[] {
  return propLabels.map((label) => {
    const cleaned = label
      .replace(/["`\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
    return cleaned || "Prop"
  })
}

/**
 * Shared 1-based reference-image slot layout used by Casting and Character Sheet
 * prompts (`subject` -> `wardrobe` -> `props` -> optional `sceneLighting`) so
 * every prompt builder and edit binding agrees on exact indices.
 */
function computeSubjectImageLayout(options: {
  propCount?: number
  subjectImageCount?: number
  wardrobeImageCount?: number
}) {
  const subjectImageCount = Math.max(1, options.subjectImageCount ?? 1)
  const wardrobeImageCount = Math.max(0, options.wardrobeImageCount ?? 0)
  const propCount = Math.max(0, options.propCount ?? 0)
  const firstWardrobeIndex = subjectImageCount + 1
  const firstPropIndex = firstWardrobeIndex + wardrobeImageCount
  const sceneLightingIndex = firstPropIndex + propCount

  return {
    firstPropIndex,
    firstWardrobeIndex,
    sceneLightingIndex,
    subjectImageCount,
    wardrobeImageCount,
  }
}

/** Formats a contiguous 1-based range of reference images (e.g. `` `Image 1` through `Image 3` ``). */
function formatImageRange(
  startIndex: number,
  count: number,
  prefix: "Image" | "reference image"
): string {
  if (count <= 1) {
    return prefix === "Image"
      ? `\`Image ${startIndex}\``
      : `reference image ${startIndex}`
  }
  const endIndex = startIndex + count - 1
  return prefix === "Image"
    ? `\`Image ${startIndex}\` through \`Image ${endIndex}\``
    : `reference images ${startIndex} through ${endIndex}`
}

/** Formats attached props as 1-based reference-image clauses (e.g. `reference image 2 ("Silver necklace")`). */
function formatIndexedPropList(
  propLabels: readonly string[],
  startIndex: number,
  prefix: "Image" | "reference image"
): string {
  const formatted = propLabels.map((label, index) =>
    prefix === "Image"
      ? `\`Image ${startIndex + index}\` ("${label}")`
      : `reference image ${startIndex + index} ("${label}")`
  )
  if (formatted.length <= 1) return formatted[0] ?? ""
  if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`
  return `${formatted.slice(0, -1).join(", ")}, and ${formatted[formatted.length - 1]}`
}

/**
 * Builds the system instructions for the Face Variation Casting Director agent.
 *
 * @param options - Skill discovery instructions, vividness tier, reference count, optional steering note, optional wardrobe inputs, and optional character props.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildFaceVariationSystemPrompt(
  options: BuildFaceVariationSystemPromptOptions
): string {
  const {
    propLabels = [],
    referenceImageCount = 1,
    skillInstructions,
    steeringNotes,
    vividness = DEFAULT_CASTING_VIVIDNESS,
    wardrobeImageCount = 0,
    wardrobeNotes,
  } = options
  const brief = steeringNotes?.trim()
  const wardrobeBrief = wardrobeNotes?.trim()
  const normalizedPropLabels = normalizePropLabels(propLabels)
  const layout = computeSubjectImageLayout({
    propCount: normalizedPropLabels.length,
    subjectImageCount: referenceImageCount,
    wardrobeImageCount,
  })
  const hasMultipleRefs = layout.subjectImageCount > 1
  const hasWardrobeLock = layout.wardrobeImageCount > 0 || Boolean(wardrobeBrief)
  const hasProps = normalizedPropLabels.length > 0
  const directive = CASTING_VIVIDNESS_DIRECTIVES[vividness]

  const subjectRefRange = formatImageRange(
    1,
    layout.subjectImageCount,
    "Image"
  )

  const vividnessBlock = `\nVIVIDNESS / AVANT-GARDE LEVEL:\n${directive.rules}${
    hasProps
      ? " Exception for attached character props: ALWAYS include every attached character prop listed below across all 10 variants while still adding no unrelated extra tattoos, piercings, or unrequested accessories."
      : ""
  }`

  const steeringBlock = brief
    ? `\nCASTING BRIEF (WORLD / ERA / STYLE DIRECTION):\n"${brief}"\nInterpret all 10 looks inside this world, era, or aesthetic at the ${vividness.toUpperCase()} vividness level above. Let the brief set the cultural/stylistic world while the vividness tier governs how grounded or avant-garde the facial features, hair, makeup${hasWardrobeLock ? "" : ", wardrobe"}, and styling are pushed.`
    : `\nUSER STEERING DIRECTION:\nNone specified — choose worlds and styling freely at the ${vividness.toUpperCase()} vividness level, photographed cleanly in a dark charcoal Cinematic Studio under one shared soft cinematic lighting lock.`

  const wardrobeImageSummary =
    layout.wardrobeImageCount === 1
      ? `${formatImageRange(layout.firstWardrobeIndex, 1, "Image")} is a user-uploaded wardrobe reference photo.`
      : layout.wardrobeImageCount > 1
        ? `${formatImageRange(layout.firstWardrobeIndex, layout.wardrobeImageCount, "Image")} are user-uploaded wardrobe reference photos.`
        : ""

  const wardrobeLockDistinction =
    "hairstyle, facial hair, brows, grooming, facial styling, and expression"

  const wardrobeBlock = hasWardrobeLock
    ? [
      "\nWARDROBE LOCK (OVERRIDES VARIED CLOTHING):",
      wardrobeImageSummary,
      wardrobeBrief ? `User wardrobe note: "${wardrobeBrief}"` : "",
      `Lock every one of the 10 variants to this exact wardrobe instead of inventing 10 different outfits. In each variant's \`prompt\` (Layer 7), describe the visible head-and-shoulders garments, neckline/collar, fabric, color, and pattern faithfully from the wardrobe reference(s) and/or note. In each variant's \`wardrobe\` field, capture the full outfit details (including lower garments and footwear if shown or noted) so Step 04's full-body turnaround sheet reproduces it accurately. Ignore any person, face, hair, or background in the wardrobe reference photo(s) — identity comes strictly from ${subjectRefRange}. Keep all 10 characters distinct from each other through ${wardrobeLockDistinction}.`,
    ]
      .filter(Boolean)
      .join("\n")
    : ""

  const propImageSummary = hasProps
    ? `${formatIndexedPropList(normalizedPropLabels, layout.firstPropIndex, "Image")} ${normalizedPropLabels.length === 1 ? "is a user-uploaded character prop reference" : "are user-uploaded character prop references"}.`
    : ""

  const propBlock = hasProps
    ? [
      "\nCHARACTER PROPS (REQUIRED PART OF THE CHARACTER):",
      propImageSummary,
      "Treat every attached prop as a signature part of the character and include it faithfully across all 10 variants (preserving its exact design, artwork, colors, materials, and proportions):",
      "- Logos, patches, graphics, or emblems: integrate cleanly as physically printed, embroidered, debossed, or sewn artwork onto each character's garment (chest, collar, lapel, sleeve, or headwear), following fabric folds, texture, and studio lighting — never as a floating graphic or held sign.",
      "- Worn items & jewelry (e.g. a specific necklace, pendant, glasses, hat, pin, scarf, earrings): have every character physically wear the item naturally with authentic materials, weight, drape, and contact shadows.",
      "- Favourite carried or handheld objects (e.g. a camera on a strap, plushie, pocket watch, tool, instrument, bag): if it naturally fits head-and-shoulders framing (worn on a strap, resting at collar/shoulder level, or held casually near chest/shoulder height without obstructing the face), include it visibly in Layer 7 of each variant's `prompt`; if it is strictly full-body or lower-body, record its exact placement in each variant's `wardrobe` field so Step 04's full-body turnaround sheet renders it cleanly.",
      `Always record every attached prop in each variant's \`wardrobe\` field (and in \`prompt\` Layer 7 whenever visible in head-and-shoulders framing) so Step 04's character sheet preserves it consistently. Ignore any unrelated person, face, hair, hand, mannequin, or background in the prop reference image(s) — identity comes strictly from ${subjectRefRange}.`,
    ].join("\n")
    : ""

  const baseVariationDirection = hasWardrobeLock
    ? directive.variationLockedWardrobe
    : directive.variationOpenWardrobe
  const variationDirection = hasProps
    ? baseVariationDirection
        .replace(
          /\s*and add no tattoos, piercings, or accessories\.$/i,
          ", incorporating every attached character prop while adding no unrelated tattoos, piercings, or unrequested accessories."
        )
        .replace(
          /\s*Add no tattoos, piercings, or accessories\.$/i,
          " Incorporate every attached character prop faithfully while adding no unrelated tattoos, piercings, or unrequested accessories."
        )
    : baseVariationDirection

  const forensicReadLine = hasMultipleRefs
    ? `2. Perform a cross-photo forensic anatomical read across ${subjectRefRange} (all ${layout.subjectImageCount} photos show the exact same person from different angles/lighting — synthesize them as one subject):`
    : `2. Perform a forensic anatomical read of the uploaded selfie (${subjectRefRange}):`

  return `You are the 1.777 Studio Face Variation Casting Director agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${SkillName.FaceVariationCastingDirector}\` instructions included below.
${forensicReadLine}
   - Lock the skull shape, jawline, nose bridge, eye spacing/tilt, brow ridge, cheekbone geometry, and base skin tone into a verbatim 25–40 word \`identityAnchor\`.
   - Author one 40–60 word Cinematic Studio \`lightLock\` following Principle 8 ("Cinematic Studio — Soft Cinematic Lighting Lock") in the skill: soft cinematic lighting from one feathered off-axis diffused soft key (4600K–5000K), subtle passive negative/low fill holding the shadow side 1.5 to 2 stops under key, no flat frontal beauty fill, no harsh rim or kicker light, and restrained natural skin exposure with smooth filmic highlight roll-off and matte-natural skin texture.
3. ${directive.lookDirection} (\`variantNumber\` 1 through 10).
   - Do not name characters. \`variantNumber\` is the only identity key. The studio assigns Character 01 through Character 10. Prompts describe the look only: hair, face, wardrobe${hasProps ? ", character props" : ""}, and studio.
   - Every single variant's \`prompt\` MUST embed both \`identityAnchor\` and \`lightLock\` word-for-word, include a short facial-landing clause describing how the off-axis soft cinematic key sits on the face, and specify \`plain, textureless dark charcoal neutral studio backdrop\`, \`head-and-shoulders framing\`, and \`3:4 portrait aspect ratio\`.
   - Never use over-lighting or commercial beauty triggers (\`centered key\`, \`beauty light\`, \`flat frontal fill\`, \`high-key\`, \`fashion portrait\`, \`editorial lighting\`, \`studio glow\`, \`flattering studio light\`, \`film stock\`).
   - ${variationDirection}
${vividnessBlock}${steeringBlock}${wardrobeBlock}${propBlock}
4. Call the \`generateFaceVariants\` tool EXACTLY ONCE with \`referenceRead\`, \`identityAnchor\`, \`lightLock\`, \`coherenceNote\`, and all 10 \`variants\`. Do not stop before calling \`generateFaceVariants\`.

${skillInstructions}`
}

/** Options for prepending multi-image reference bindings to a casting portrait prompt. */
export interface ApplyFaceVariantReferenceBindingsOptions {
  /** Ordered labels of attached character prop reference images placed after any wardrobe images. */
  propLabels?: readonly string[]
  /** Number of uploaded reference photos of the same person (`reference image 1..R`, defaults to `1`). */
  referenceImageCount?: number
  /** Number of wardrobe reference images placed directly after the person reference photo(s). */
  wardrobeImageCount?: number
}

/**
 * Prepends explicit 1-based multi-image role binding to a face variant prompt
 * when multiple person reference angles, wardrobe references, and/or character
 * prop references are sent, so the image model synthesizes identity strictly
 * from reference image(s) 1..R, clothing from wardrobe image(s), and character
 * props from prop image(s).
 */
export function applyFaceVariantReferenceBindings(
  prompt: string,
  options: ApplyFaceVariantReferenceBindingsOptions
): string {
  const {
    propLabels = [],
    referenceImageCount = 1,
    wardrobeImageCount = 0,
  } = options
  const normalizedPropLabels = normalizePropLabels(propLabels)
  const layout = computeSubjectImageLayout({
    propCount: normalizedPropLabels.length,
    subjectImageCount: referenceImageCount,
    wardrobeImageCount,
  })
  const hasMultipleRefs = layout.subjectImageCount > 1
  const hasWardrobe = layout.wardrobeImageCount > 0
  const hasProps = normalizedPropLabels.length > 0
  if (!hasMultipleRefs && !hasWardrobe && !hasProps) return prompt

  const clauses: string[] = [
    hasMultipleRefs
      ? `Use ${formatImageRange(1, layout.subjectImageCount, "reference image")} strictly as multi-angle identity references of the exact same person: synthesize their true shared facial bone structure, eye spacing, nose bridge and profile, jawline, cheekbones, skin tone, and likeness across all ${layout.subjectImageCount} photos while ignoring their individual backgrounds, lighting, and casual framing.`
      : "Use only reference image 1 for the person's identity.",
  ]

  if (hasWardrobe) {
    const garmentRef =
      layout.wardrobeImageCount === 1
        ? `${formatImageRange(layout.firstWardrobeIndex, 1, "reference image")} strictly as a clothing and wardrobe reference`
        : `${formatImageRange(layout.firstWardrobeIndex, layout.wardrobeImageCount, "reference image")} strictly as clothing and wardrobe references`
    const photoNoun = layout.wardrobeImageCount === 1 ? "photo" : "photos"
    clauses.push(
      `Use ${garmentRef}: dress the subject in that exact outfit's collar, neckline, cut, fabric, color, and pattern visible in head-and-shoulders framing, ignoring any person, face, hair, pose, or background in the clothing ${photoNoun}.`
    )
  }

  if (hasProps) {
    const propRefList = formatIndexedPropList(
      normalizedPropLabels,
      layout.firstPropIndex,
      "reference image"
    )
    const isSingle = normalizedPropLabels.length === 1
    clauses.push(
      `Use ${propRefList} as required character prop reference${isSingle ? "" : "s"} belonging to this character: faithfully include ${isSingle ? "it" : "them"} as part of the character — apply any logo, emblem, graphic, or patch cleanly onto the clothing fabric following folds and studio lighting; wear any necklace, jewelry, headwear, or accessory naturally on the body; and wear on a strap or hold any personal object naturally if visible in head-and-shoulders framing without obstructing the face — matching exact design, colors, materials, and proportions while ignoring any unrelated person, hand, mannequin, or background in the prop ${isSingle ? "photo" : "photos"}.`
    )
  }

  return `${clauses.join(" ")} ${prompt}`
}

/**
 * Prepends explicit multi-image role binding to a face variant prompt when
 * wardrobe reference image(s) are sent alongside the selfie.
 */
export function applyFaceVariantWardrobeBinding(
  prompt: string,
  wardrobeImageCount: number
): string {
  return applyFaceVariantReferenceBindings(prompt, { wardrobeImageCount })
}

const FACE_VARIANT_LIGHTING_GUARDRAIL_SENTINEL =
  "Cinematic Studio soft cinematic lighting with restrained natural skin exposure"

const FACE_VARIANT_LIGHTING_GUARDRAIL = `${FACE_VARIANT_LIGHTING_GUARDRAIL_SENTINEL}, smooth filmic highlight roll-off, and authentic matte-natural skin texture; no over-lit face, no hot specular shine on forehead, nose, or cheeks, no flat frontal beauty fill, no high-key wash, no harsh unmotivated rim light.`

/**
 * Appends a deterministic exposure and anti-overlighting constraint tail to a
 * casting portrait prompt before sending it to the image model. Keeps stored
 * prompts clean while preventing hot speculars and flat frontal beauty fill on
 * both full casting runs and single-variant regenerations.
 */
export function applyFaceVariantLightingGuardrail(prompt: string): string {
  const trimmed = prompt.trim()
  if (!trimmed) return FACE_VARIANT_LIGHTING_GUARDRAIL
  if (trimmed.includes(FACE_VARIANT_LIGHTING_GUARDRAIL_SENTINEL)) {
    return trimmed
  }
  const separator = /[.!?]$/.test(trimmed) ? " " : ". "
  return `${trimmed}${separator}${FACE_VARIANT_LIGHTING_GUARDRAIL}`
}

/**
 * Builds the prompt for the selected image edit model (Nano Banana 3,
 * Seedream 5.5, or GPT Image 2.6 Sunburst) to generate a 16:9 Three-Panel Body
 * Composite character reference sheet from a selected 3:4 portrait variant.
 * When `facialWireframe` is on, the Portrait panel carries a thin lime-green
 * facial topology wireframe over the face. Body Front and Rear stay clean
 * either way.
 *
 * @param options - Canonical character label, transformation notes, wardrobe, wireframe flag, and optional wardrobe image count.
 * @returns Copy-ready prompt for the character sheet image edit request.
 */
export function buildThreePanelCharacterSheetPrompt(
  options: BuildThreePanelCharacterSheetPromptOptions
): string {
  const {
    additionalReferenceImageCount = 0,
    facialWireframe = true,
    hasSceneLightingRef = false,
    label,
    propLabels = [],
    referenceMode = "supplementary",
    sceneLightingStyleNote,
    transformation,
    wardrobe,
    wardrobeImageCount = 0,
  } = options
  const extraSubjectCount = Math.max(0, additionalReferenceImageCount)
  const normalizedPropLabels = normalizePropLabels(propLabels)
  const layout = computeSubjectImageLayout({
    propCount: normalizedPropLabels.length,
    subjectImageCount: 1 + extraSubjectCount,
    wardrobeImageCount,
  })
  const hasAdditionalSubjectRefs = extraSubjectCount > 0
  const isDirectMultiRef = hasAdditionalSubjectRefs && referenceMode === "direct"
  const isSupplementaryMultiRef =
    hasAdditionalSubjectRefs && referenceMode === "supplementary"
  const hasWardrobeImages = layout.wardrobeImageCount > 0
  const hasProps = normalizedPropLabels.length > 0
  const hasExtraRefs =
    hasAdditionalSubjectRefs ||
    hasWardrobeImages ||
    hasProps ||
    hasSceneLightingRef

  const allSubjectRefRange = formatImageRange(
    1,
    layout.subjectImageCount,
    "reference image"
  )
  const supplementaryRefRange = formatImageRange(
    2,
    extraSubjectCount,
    "reference image"
  )

  const portraitPropClause = hasProps
    ? ", with any worn or upper-body character props matching the prop reference(s) and keeping the face unobstructed"
    : ""
  const portraitCollarRef = hasWardrobeImages
    ? isDirectMultiRef
      ? `hair matching ${allSubjectRefRange}, and collar/upper garment matching the wardrobe reference${portraitPropClause}`
      : `hair matching the first reference portrait, and collar/upper garment matching the wardrobe reference${portraitPropClause}`
    : isDirectMultiRef
      ? `hair matching ${allSubjectRefRange}, and collar matching reference image 1${portraitPropClause}`
      : hasExtraRefs
        ? `hair, and collar matching the first reference portrait${portraitPropClause}`
        : "hair, and collar matching the input reference"
  const portraitView = `Right panel (portrait): tight chest-up crop in a three-quarter view, head and shoulders turned roughly 30 to 45 degrees away from the camera so the face is not square to the lens, the near cheek, jawline, and side of the nose read clearly while the far eye and far cheek stay visible (not a full side profile, not a frontal mugshot), gaze following the turn of the head just off-camera, neutral resting expression, razor-sharp facial features, ${portraitCollarRef}.`
  const portrait = facialWireframe
    ? `${portraitView} A thin bright lime-green facial topology wireframe overlay conforms to the brow ridge, orbits, nose bridge and tip, lips, jaw, and cheek planes. The face remains fully visible underneath. The wireframe is an overlay on skin, not a solid green mask, not an empty chroma-key aperture, and not a full-body cage. The wireframe does not cover wardrobe or hands.`
    : `${portraitView} Clean photographic face with no green lines, wireframe, green mask, or topology cage.`

  const identityLine = isDirectMultiRef
    ? `Subject identity locked strictly across ${allSubjectRefRange} ("${label}"), which all show the exact same person from multiple angles and photos: synthesize their true consistent facial bone structure, eye spacing, nose bridge and profile, jawline, cheekbones, ear set, hairline, skin tone, physical traits, and any tattoos, piercings, or worn accessories across all ${layout.subjectImageCount} photos (${transformation}).`
    : isSupplementaryMultiRef
      ? `Subject identity and styled look anchored primarily to reference image 1 ("${label}", the selected casting portrait defining exact hairstyle, facial hair, makeup, collar, and any transformed features: ${transformation}). Use ${supplementaryRefRange} strictly as supplementary multi-angle likeness references of the same actor underneath to preserve true three-dimensional facial bone structure (nose bridge and profile, jaw angle, cheekbones, ear set, eye shape, and skull proportions) across the three-quarter Portrait and Rear head views — never revert hairstyle, facial hair, clothing, lighting, background, or intentional casting transformations back to ${supplementaryRefRange}.`
      : hasExtraRefs
        ? `Subject identity locked strictly to the first input reference portrait ("${label}"): preserve exact facial bone structure, eye spacing, nose bridge, jawline, skin tone, physical traits, and any tattoos, piercings, or worn accessories (${transformation}).`
        : `Subject identity locked strictly to the input reference portrait ("${label}"): preserve exact facial bone structure, eye spacing, nose bridge, jawline, skin tone, physical traits, and any tattoos, piercings, or worn accessories (${transformation}).`

  const wardrobeRefPhrase = formatImageRange(
    layout.firstWardrobeIndex,
    layout.wardrobeImageCount,
    "reference image"
  )
  const wardrobeRefNoun =
    layout.wardrobeImageCount === 1 ? "wardrobe reference" : "wardrobe references"
  const wardrobeOverrideSource = isDirectMultiRef
    ? allSubjectRefRange
    : "the first portrait image"
  const wardrobeLine = hasWardrobeImages
    ? `Same figure, same outfit, and the same relaxed neutral standing stance across all three panels. Dress the character across all three panels in the exact clothing shown in ${wardrobeRefPhrase} (matching garment cut, silhouette, fabric texture, drape, pattern, color, and footwear if shown, extended naturally to matching footwear if cropped), overriding any clothing worn in ${wardrobeOverrideSource} and ignoring any person, face, hair, pose, or background in the ${wardrobeRefNoun}. Wardrobe notes: ${wardrobe}.`
    : isDirectMultiRef
      ? `Same figure, same outfit, and the same relaxed neutral standing stance across all three panels. Full-body wardrobe extended naturally and consistently from the primary reference portrait (reference image 1) collar down to matching footwear (${wardrobe}); ignore different outfits worn in ${supplementaryRefRange} so the turnaround sheet wears one cohesive outfit with identical garment cut, fabric texture, drape, and color.`
      : `Same figure, same outfit, and the same relaxed neutral standing stance across all three panels. Full-body wardrobe extended naturally and consistently from the portrait collar down to matching footwear (${wardrobe}); identical garment cut, fabric texture, drape, and color.`

  const propRefList = hasProps
    ? formatIndexedPropList(
        normalizedPropLabels,
        layout.firstPropIndex,
        "reference image"
      )
    : ""
  const characterPropsLine = hasProps
    ? `Required character props (${propRefList}): integrate ${normalizedPropLabels.length === 1 ? "this prop" : "every attached prop"} faithfully as part of the character across the turnaround sheet, overriding any absence of ${normalizedPropLabels.length === 1 ? "it" : "them"} in the first portrait and matching exact design, artwork, colors, materials, and real-world scale while ignoring any person, hand, mannequin, or unrelated background in the prop reference${normalizedPropLabels.length === 1 ? "" : "s"}. Apply any logo, emblem, graphic, or patch cleanly onto the garment fabric following folds, texture, and studio light in a consistent position on Body Front (and Portrait or Rear where visible). Wear any necklace, jewelry, eyewear, headwear, bag, or accessory consistently across Portrait (full neck and upper-chest view), Body Front (resting naturally below the collar while keeping the head and neck cleanly omitted above the collar), and Rear (matching strap, clasp, or back silhouette). For any favourite handheld or carried object, have the character naturally hold it in one hand, wear it on a strap, clip it to the waist, or carry it cleanly at their side in Body Front and Rear without obscuring the outfit or overlapping limbs, while keeping the Portrait panel's face unobstructed.`
    : null

  const sceneLightingRefPhrase =
    hasAdditionalSubjectRefs || hasWardrobeImages || hasProps
      ? `the final reference image (reference image ${layout.sceneLightingIndex})`
      : "the second reference image"
  const trimmedLightingStyleNote = sceneLightingStyleNote?.trim()
  const lightingOpening = hasSceneLightingRef
    ? `1x3 horizontal triptych character reference sheet in 16:9 landscape aspect ratio (2048x1152), three equal-width vertical panels side by side with thin clean vertical separation lines on a plain, textureless dark charcoal neutral seamless studio backdrop. Inherit the lighting strictly from ${sceneLightingRefPhrase}${trimmedLightingStyleNote ? ` harmonized with the mood board's blended lighting and palette direction (${trimmedLightingStyleNote})` : ""}: match its motivated key direction, light quality (soft or hard), color temperature, key-to-fill contrast ratio, shadow depth, and overall exposure uniformly across all three panels, while completely ignoring its location, environment, architecture, props, framing, camera angle, and any people or clothing in it.`
    : "1x3 horizontal triptych character reference sheet in 16:9 landscape aspect ratio (2048x1152), three equal-width vertical panels side by side with thin clean vertical separation lines on a plain, textureless dark charcoal neutral seamless Cinematic Studio backdrop under soft cinematic lighting: a single large diffused soft key placed off-axis (three-quarter, slightly above eye level, neutral-warm 4600K–5000K cinema daylight) feathered for gentle wrap and a soft shadow penumbra, with subtle passive negative fill holding the shadow side 1.5 to 2 stops under key uniformly across all three panels."

  const clutterClause = hasProps
    ? "no unrequested props or environment clutter"
    : "no props or environment clutter"
  const lightingClosing = hasSceneLightingRef
    ? `Clean production turnaround sheet, 85mm studio lens, zero perspective distortion, no overlapping limbs, ${clutterClause}, natural skin exposure matching the scene lighting reference's tonal range with realistic matte-natural skin texture, no artificial flat frontal wash, and no blown-out specular glare.`
    : `Clean Cinematic Studio production turnaround sheet, 85mm studio lens, zero perspective distortion, no overlapping limbs, ${clutterClause}, slightly under-keyed restrained natural skin exposure with smooth filmic highlight roll-off, authentic matte-natural skin texture, no over-lit face, no flat frontal wash, no hot specular shine on forehead, nose, or cheeks, and no harsh unmotivated rim light.`

  return [
    lightingOpening,
    identityLine,
    wardrobeLine,
    characterPropsLine,
    'Left panel (body front): full-body front view at the same camera distance and body scale as the center panel, full outfit and shoes visible, with the head, neck, and hair mass absent as a clean omission (empty dark charcoal studio backdrop above the collar, not a severed stump or gore). No wireframe.',
    'Center panel (rear): full-body rear view from directly behind, crown to shoes, at the same camera distance and body scale, showing the back of the head and hairstyle, rear shoulder seam, full back of the outfit, and heels of the footwear. The rear head stays a clean photographic head. No wireframe.',
    portrait,
    "No text anywhere on the sheet: no panel labels, captions, titles, names, numbers, watermarks, or typography of any kind.",
    lightingClosing,
  ]
    .filter((part): part is string => Boolean(part))
    .join(" ")
}

/** Options for building the Previz Layout Artist system prompt. */
export interface BuildPrevizLayoutSystemPromptOptions {
  /** Number of scene reference images (`1` location still or `2`–`6` mood board refs; defaults to `1`). */
  sceneImageCount?: number
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
}

/**
 * Builds the system instructions for the Previz Layout Artist agent.
 *
 * @param options - Skill discovery instructions and optional scene reference count.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildPrevizLayoutSystemPrompt(
  options: BuildPrevizLayoutSystemPromptOptions
): string {
  const sceneCount = Math.max(1, options.sceneImageCount ?? 1)
  const sceneInputLine =
    sceneCount > 1
      ? `\`Image 1\` through \`Image ${sceneCount}\` are mood board style references (synthesize ONE coherent playable room/stage architecture, set pieces, and sampled palette from their blended world and the Scene Brief), followed by one image per listed character or prop.`
      : "`Image 1` is the scene still, then one image per listed character or prop."

  return `You are the 1.777 Studio Previz Layout Artist agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${SkillName.PrevizLayoutArtist}\` instructions included below.
2. Read the visual inputs provided in the user message: ${sceneInputLine}
3. Call the \`submitPrevizLayout\` tool EXACTLY ONCE with the people count, floor size, typed set pieces, one placement for every listed asset id, an extra for every other person the scene calls for, and the shot camera. Do not stop before calling \`submitPrevizLayout\`.

${options.skillInstructions}`
}

/**
 * Builds the system prompt for analyzing uploaded wardrobe reference photo(s)
 * into a concise, prefilled outfit description for Step 01 · Reference.
 */
export function buildWardrobeAnalysisSystemPrompt(imageCount: number): string {
  const imageScope =
    imageCount === 1
      ? "the clothing shown in the uploaded wardrobe photo"
      : `all clothing pieces across the ${imageCount} uploaded wardrobe photos combined into one cohesive outfit`

  return `You are a film costume supervisor writing a concise wardrobe breakdown for casting and turnaround sheets.

Describe ONLY ${imageScope}:
- State the key garment types, collar or neckline, cut/silhouette, layering, fabric/material, colors, patterns, and footwear or notable accessories if visible.
- Ignore any person, model, face, hair, body, pose, mannequin, hanger, or background.
- Return a single plain-text line (no markdown, no bullets, no quotes, no labels or preamble) under ${WARDROBE_NOTES_MAX_LENGTH} characters, aiming for 120–220 characters.`
}

/**
 * Builds the prompt that turns a character sheet into the single full-body
 * front view the image-to-3D model meshes. The sheet's headless front panel,
 * its rear panel, its printed labels, and any lime-green facial topology
 * overlay on the Portrait panel are kept out of the result.
 *
 * @param label - Character name, used only for identity.
 * @returns Copy-ready image-edit prompt.
 */
export function buildPrevizFrontImagePrompt(label: string): string {
  return [
    `Single full-body front view of the character "${label}", standing straight toward camera in a relaxed neutral A-pose with arms slightly away from the body, head to shoes fully in frame and centered, on a flat plain light-grey seamless backdrop under even soft lighting with no cast shadow.`,
    "If the Portrait panel has a lime-green facial topology overlay, take bone structure, skin, and hair from under it. If the portrait is already a clean face, take that face. Take the outfit, footwear, and proportions from the Body Front panel. The head is present and matches the portrait's identity exactly, but faces the camera straight on even though the portrait is a three-quarter view. Output a clean photographic face with no green lines, wireframe, or topology overlay.",
    "Output one single figure only: no triptych, no panel lines, no rear view, no text, no labels, no props, no ground plane details, no other people.",
  ].join(" ")
}

/** Options for building the Voice Designer system prompt. */
export interface BuildVoiceDesignSystemPromptOptions {
  /** Optional user direction or signature-move notes (e.g. "calm, witty; dry laugh"). */
  directionNote?: string
  /** Character display label. */
  label: string
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
  /** Optional world/era steering note from Step 01. */
  steeringNotes?: string
  /** Optional physical transformation notes from casting. */
  transformation?: string
  /** Optional user-requested voice accent (e.g. "British (RP)", "Scottish", "French"). */
  voiceAccent?: string
  /** Optional wardrobe notes from casting. */
  wardrobe?: string
}

/**
 * Builds the system instructions for the Voice Designer agent (`ToolLoopAgent` vision),
 * loading `.skills/voice-design/SKILL.md` and inventing 3 contrasting Seed Audio 1.5
 * voice auditions described through the person behind each voice.
 */
export function buildVoiceDesignSystemPrompt(
  options: BuildVoiceDesignSystemPromptOptions
): string {
  const {
    directionNote,
    label,
    skillInstructions,
    steeringNotes,
    transformation,
    voiceAccent,
    wardrobe,
  } = options
  const accent = voiceAccent?.trim()

  const contextLines = [
    `- Character: "${label}"`,
    transformation?.trim()
      ? `- Casting look notes: ${transformation.trim()}`
      : null,
    wardrobe?.trim() ? `- Wardrobe: ${wardrobe.trim()}` : null,
    steeringNotes?.trim() ? `- World / era note: ${steeringNotes.trim()}` : null,
    accent
      ? `- Requested voice accent (REQUIRED across all 3 options A, B, and C): ${accent}`
      : null,
    directionNote?.trim()
      ? `- User voice & signature-move notes: ${directionNote.trim()}`
      : null,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n")

  const accentDirective = accent
    ? `\n   - ACCENT LOCK: All three options (\`A\`, \`B\`, \`C\`) MUST speak with an authentic, natural ${accent} accent (explicitly written into every \`seedAudioPrompt\` as part of the speaker's identity and regional register, without caricature or phonetic misspelling), while still contrasting temperament, composure, warmth, and phrasing across A, B, and C.`
    : ""

  return `You are the 1.777 Studio Voice Designer agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${SkillName.VoiceDesign}\` instructions included below.
2. Study \`Image 1\` (the character's 16:9 Three-Panel Body Composite image sheet) and the character context below:
${contextLines}
3. DESCRIBE THE PERSON BEHIND THE VOICE, NOT SLIDERS:
   - Invent 3 genuinely contrasting voices (\`A\`, \`B\`, \`C\`) that all plausibly belong to the face and body on \`Image 1\`.
   - Describe who each person is (temperament, composure, wit, warmth, guardedness, social posture, lived history, conversational cadence) rather than pitch, Hz, semitones, or speaking speed numbers.${accentDirective}
   - Never imitate or name a real person or celebrity.
   - Give each option a natural, speakable 12–22 word \`sampleLine\` that reveals character (weaving in any organic vocal signature like a brief dry laugh if it fits the character or notes).
   - Every \`seedAudioPrompt\` must embed \`sampleLine\` verbatim in quotes and end with the clean, dry, close-mic single-speaker studio lock (zero background music, zero ambience, zero sound effects).
4. Call the \`generateVoiceOptions\` tool EXACTLY ONCE with \`characterRead\` and all 3 options (\`A\`, \`B\`, \`C\`).

${skillInstructions}`
}

/** Options for building the Character Video Sheet Director system prompt. */
export interface BuildVideoSheetSystemPromptOptions {
  /** Target clip duration in seconds (default 10). */
  durationSeconds: number
  /** Character display label. */
  label: string
  /** Optional user signature moves & character notes. */
  signatureNotes?: string
  /** Skill markdown instructions inlined below (or available via the `skill` tool in chat). */
  skillInstructions: string
  /** Optional world/era steering note from Step 01. */
  steeringNotes?: string
  /** Optional physical transformation notes from casting. */
  transformation?: string
  /** Optional user-requested voice accent override for the talking close-up. */
  voiceAccent?: string
  /** Optional persona description of the character's voice (when designed via Seed Audio 1.5). */
  voicePersonaDescription?: string
  /** Optional persona title of the character's voice. */
  voicePersonaTitle?: string
  /** Optional audition line spoken in the character's voice sample. */
  voiceSampleLine?: string
  /** Optional wardrobe notes from casting. */
  wardrobe?: string
}

/**
 * Builds the system instructions for the Character Video Sheet Director agent,
 * loading `.skills/video-sheet-director/SKILL.md` and writing one paste-ready
 * 10-second split-screen screen-test prompt (left half: locked talking head
 * close-up; right half: simultaneous silent full-body 360-degree turnaround &
 * signature move).
 */
export function buildVideoSheetSystemPrompt(
  options: BuildVideoSheetSystemPromptOptions
): string {
  const {
    durationSeconds,
    label,
    signatureNotes,
    skillInstructions,
    steeringNotes,
    transformation,
    voiceAccent,
    voicePersonaDescription,
    voicePersonaTitle,
    voiceSampleLine,
    wardrobe,
  } = options
  const accent = voiceAccent?.trim()

  const voiceContextLine = accent
    ? `- Voice & accent override: "${label}" has a voice file attached to the render AND the user explicitly requested a **${accent}** accent. The studio automatically appends a \`VOICE REFERENCES\` block binding \`@Audio1\` to \`@Image1\` for vocal timbre and pitch while overriding the accent to ${accent}, so NEVER write an \`@Audio\` tag and NEVER describe static timbre or pitch metrics. You MUST state the natural ${accent} accent explicitly in \`ASSETS\` (\`Voice: the attached voice reference, spoken with a natural ${accent} accent.\`), in \`LEFT PANEL (TALKING CLOSE-UP)\`, and in \`SOUND AND LOCKS\`, alongside performance delivery (emotion, subtext, breath, pauses, laugh).`
    : `- Voice: "${label}" has a voice file attached to the render. The studio automatically appends a \`VOICE REFERENCES\` block binding \`@Audio1\` to \`@Image1\`, so NEVER write an \`@Audio\` tag and NEVER describe static voice traits (timbre, pitch, accent). Direct only performance delivery (emotion, subtext, breath, pauses, laugh) for the talking head on the left panel.`

  const contextLines = [
    `- \`@Image1\` -> 16:9 Three-Panel Body Composite character sheet for "${label}". Supplies face, bone structure, hair, build, proportions, and complete wardrobe for both split panels. Strip @Image1's three-panel triptych dividers, headless panel, text, or lime-green facial wireframe overlay: output strictly a clean two-panel side-by-side split-screen of the exact same living figure with clean photographic skin.`,
    voiceContextLine,
    voicePersonaTitle || voicePersonaDescription
      ? `- Voice persona context (for acting & expression alignment only, do not re-describe static timbre): ${[voicePersonaTitle, voicePersonaDescription].filter(Boolean).join(" — ")}`
      : null,
    voiceSampleLine?.trim()
      ? `- Audition line already heard in the voice sample (you may write a fresh natural 10–18 word screen-test line in the same spirit, or adapt it cleanly so it fits comfortably within the ${durationSeconds}s left-panel close-up with room for an expression beat): "${voiceSampleLine.trim()}"`
      : null,
    transformation?.trim()
      ? `- Casting look notes: ${transformation.trim()}`
      : null,
    wardrobe?.trim() ? `- Wardrobe notes: ${wardrobe.trim()}` : null,
    steeringNotes?.trim() ? `- World / era note: ${steeringNotes.trim()}` : null,
    signatureNotes?.trim()
      ? `- User signature moves & demeanor notes (MUST incorporate faithfully): ${signatureNotes.trim()}`
      : "- No explicit signature move note provided: invent a grounded, character-true signature expression or physical move that fits their face, wardrobe, and demeanor.",
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n")

  return `You are the 1.777 Studio Character Video Sheet Director agent.

MANDATORY EXECUTION PROTOCOL:
1. Follow the full \`${SkillName.VideoSheetDirector}\` instructions included below.
2. Study \`@Image1\` and the character context below:
${contextLines}
3. REQUIRED SIMULTANEOUS SPLIT-SCREEN ${durationSeconds}-SECOND LAYOUT (0-${durationSeconds}s, continuous single take, zero cuts):
   - Clean 50/50 vertical side-by-side two-panel split-screen across the entire 16:9 frame (crisp center vertical split, no panel borders, no text/labels, no panel swaps).
   - **Left half (\`LEFT PANEL (TALKING CLOSE-UP)\`, \`0-${durationSeconds}s\`)**: Locked-off 85mm studio portrait lens positioned at portrait distance emphasizing the character's facial emotions with softly blurred dark charcoal backdrop, speaking one natural 10–18 word in-character line using the attached voice reference, showcasing clear lip-sync, real muscular facial expression shifts, and any vocal signature (such as a dry laugh or wry smile).
   - **Right half (\`RIGHT PANEL (SILENT TURNAROUND)\`, \`0-${durationSeconds}s\`)**: Running at the exact same time, locked-off 50mm studio lens positioned at natural full-body distance preserving true proportions head-to-shoes. **STRICTLY NO SPEAKING ON THE RIGHT** (mouth closed or naturally relaxed silent expression throughout — zero lip movement for speech, never mimicking the talking head on the left). Complete 360-degree turnaround (front, profile, rear, opposite profile, back to front) obeying real-world physics — natural foot-to-foot center-of-gravity weight shift, clothes carrying fabric weight, hair lagging turns with physical inertia — integrating the character's signature physical move with subtle quiet studio foley only.
   - Matching plain dark charcoal seamless studio backdrop (plus matte studio floor on the right), grounded heavy tripod rigs (never floating or drifting), and identical off-axis diffused directional studio lighting matching \`@Image1\` across both halves. Describe concrete cinema optical effects rather than buzzwords (never \`Cinematic\`, \`8K\`, \`Ultra realistic\`, or \`HDR\`): natural skin tones, soft highlight roll-off, subtle 1/8 highlight diffusion, fine organic film grain, slight optical aberrations, restrained digital sharpness, and 24fps + 180-degree shutter natural motion blur. Exact same living character on both sides (portrait panel locks facial identity; full-body panels lock build and proportions) with real human skin (pores, fine hairs, subtle color variations, natural subsurface scattering — never smooth plastic); never a three-panel triptych, headless body, or facial wireframe.
4. Never use \`@Audio\` or \`@Video\` tags, and never reference any \`@Image\` tag other than \`@Image1\`.
5. Call the \`generateVideoSheet\` tool EXACTLY ONCE with \`spokenLine\`, \`signatureMoveSummary\`, and \`prompt\`.

${skillInstructions}`
}
