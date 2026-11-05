import { type DirectorStoryIdeaGenre, SkillName } from "./constants"
import type { DirectorFrameRef } from "./types"

/** Options for building the Burst Shooting Director system prompt. */
export interface BuildBurstShootingSystemPromptOptions {
  /** Ordered list of selected character labels corresponding to `@Image 2..N`. */
  characterLabels: readonly string[]
  /** Ordered list of included prop labels, referenced after the character sheets. */
  propLabels?: readonly string[]
  /** Optional scene description or dramatic action brief from the user. */
  sceneBrief?: string
  /** Dynamic skill discovery instructions from `bash-tool`. */
  skillInstructions: string
}

/** Options for building the Epic Director system prompt. */
export interface BuildEpicDirectorSystemPromptOptions {
  /** Optional creative brief from the user. */
  brief?: string
  /** Ordered character labels corresponding to `@Image 1..N`. */
  characterLabels: readonly string[]
  /** Target duration in seconds applied to every variation. */
  durationSeconds: number
  /** Ordered selected stills corresponding to `@Image N+1..`. */
  frames: readonly Pick<
    DirectorFrameRef,
    "burstId" | "caption" | "timestampSeconds"
  >[]
  /** Dynamic skill discovery instructions from `bash-tool`. */
  skillInstructions: string
}

/** Options for building the Epic Director story-ideas system prompt. */
export interface BuildDirectorStoryIdeasSystemPromptOptions {
  /** Genres in card order. Write one logline for each. */
  genres: readonly DirectorStoryIdeaGenre[]
  /** Hard ceiling on each logline, in characters. The genre label is separate. */
  maxLength: number
}

/** Options for building the Frame Selects Editor system prompt. */
export interface BuildFrameSelectsSystemPromptOptions {
  /** Number of candidate frames attached after the character sheets. */
  candidateCount: number
  /** Ordered character labels for the attached character sheets. */
  characterLabels: readonly string[]
  /** Dynamic skill discovery instructions from `bash-tool`. */
  skillInstructions: string
}

/** Options for building the Face Variation Casting Director system prompt. */
export interface BuildFaceVariationSystemPromptOptions {
  /** Dynamic skill discovery instructions from `bash-tool`. */
  skillInstructions: string
  /** Optional 1-line creative direction or world/era steering note from the user. */
  steeringNotes?: string
}

/** Options for building the Three-Panel Body Composite character sheet prompt. */
export interface BuildThreePanelCharacterSheetPromptOptions {
  /** Canonical name, `Character 01` through `Character 10`. */
  label: string
  /** Physical transformation details from the selected variant. */
  transformation: string
  /** Wardrobe and collar details from the selected variant. */
  wardrobe: string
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
    characterLabels,
    propLabels = [],
    sceneBrief,
    skillInstructions,
  } = options
  const firstPropImageIndex = characterLabels.length + 2

  const imageMappingLines = [
    "- `@Image 1` -> Uploaded 16:9 Scene Visual Still (environment, lighting, architecture, atmosphere).",
    ...characterLabels.map(
      (label, index) =>
        `- \`@Image ${index + 2}\` -> Three-Panel Body Composite Character Sheet for "${label}".`
    ),
    ...propLabels.map(
      (label, index) =>
        `- \`@Image ${firstPropImageIndex + index}\` -> Prop Sheet for "${label}".`
    ),
  ].join("\n")

  const propsRule =
    propLabels.length > 0
      ? `\n   - Prop sheets (\`@Image ${firstPropImageIndex}\`${propLabels.length > 1 ? `..@Image ${firstPropImageIndex + propLabels.length - 1}` : ""}) are optional set dressing and hand props: feature each prop only in bursts where it fits the action naturally, reference it by its \`@Image\` tag when it appears, and keep its exact design, materials, color, and real-world scale from the sheet. Never treat a prop sheet as a character or as the environment.`
      : ""

  const briefSection = sceneBrief?.trim()
    ? `\nUSER SCENE BRIEF:\n"${sceneBrief.trim()}"\nIncorporate this dramatic action and staging into all 3 bursts.`
    : "\nUSER SCENE BRIEF:\nNo explicit text brief provided — infer the dramatic action, tension, and atmosphere directly from `@Image 1` and the cast in `@Image 2+`."

  return `You are the 1.777 Studio Burst Shooting Director agent.

MANDATORY EXECUTION PROTOCOL:
1. First, call the \`skill\` tool with \`skillName: "${SkillName.BurstShootingDirector}"\` to load your full Burst Shooting Director instructions.
2. Read the visual inputs provided in the user message:
${imageMappingLines}
${briefSection}
3. BLOCKING MODE IS OFF:
   - NEVER use \`C1\`-\`C12\` camera codes anywhere. Every camera position must be self-describing in plain cinematic English.
   - Anchor every burst prompt to \`@Image 1\` for the environment/lighting and \`@Image 2\`${characterLabels.length > 1 ? `..@Image ${characterLabels.length + 1}` : ""} for character identity and wardrobe.${propsRule}
   - Lock subject, action, environment, and lighting inside every burst prompt. Do not return a separate scene note, blocking diagram, or run order.
4. Call the \`generateBurstVideos\` tool EXACTLY ONCE with:
   - \`bursts\`: All 3 5-second Seedance 2.5 Draft bursts in order (\`A\`, \`B\`, \`C\`), each with \`0–1s\`, \`1–2.5s\`, \`2.5–4s\`, \`4–5s\` beats and an \`Audio:\` line.

${skillInstructions}`
}

/**
 * Builds the system instructions for the Epic Director agent.
 *
 * @param options - Character labels, selected stills, duration, optional brief, and skill instructions.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildEpicDirectorSystemPrompt(
  options: BuildEpicDirectorSystemPromptOptions
): string {
  const { brief, characterLabels, durationSeconds, frames, skillInstructions } =
    options
  const firstFrameImageIndex = characterLabels.length + 1

  const imageMappingLines = [
    ...characterLabels.map(
      (label, index) =>
        `- \`@Image ${index + 1}\` -> Three-Panel Body Composite Character Sheet for "${label}" (identity, wardrobe, and proportions only).`
    ),
    ...frames.map(
      (frame, index) =>
        `- \`@Image ${firstFrameImageIndex + index}\` -> Still from Burst ${frame.burstId} at ${frame.timestampSeconds.toFixed(1)}s: "${frame.caption}" (environment, lighting, composition, and mood).`
    ),
  ].join("\n")

  const briefSection = brief?.trim()
    ? `\nUSER BRIEF:\n"${brief.trim()}"\nBuild both videos around this intent.`
    : "\nUSER BRIEF:\nNo explicit brief provided: infer the scene beat and its story change directly from the stills and the cast."

  return `You are the 1.777 Studio Epic Director agent.

MANDATORY EXECUTION PROTOCOL:
1. First, call the \`skill\` tool with \`skillName: "${SkillName.SeedanceEpicDirector}"\` to load your full Epic Director instructions.
2. Read the visual inputs provided in the user message:
${imageMappingLines}
${briefSection}
3. TARGET DURATION: ${durationSeconds} seconds for both videos. The Action beats of each prompt sum to exactly ${durationSeconds} seconds.
4. Reference every cast member as \`Name: @Image N\` using their sheet tag, and anchor environment, lighting, and composition to the stills' \`@Image\` tags the same way. Never invent \`@Image\` numbers outside \`@Image 1\`..\`@Image ${characterLabels.length + frames.length}\`, and never use \`@Video\` or \`@Audio\`.
5. Write exactly 2 prompts: \`videos[0]\` is the continuous shot and \`videos[1]\` is the multi-shot cut. Then call the \`generateDirectorVideos\` tool EXACTLY ONCE with both in \`videos\`, each with a \`styleLabel\`, a \`stageArchitecture\`, and a complete \`prompt\`.

${skillInstructions}`
}

/** What each genre must do, as a situation rather than a mood. */
const STORY_IDEA_GENRE_SITUATIONS: Record<DirectorStoryIdeaGenre, string> = {
  comedy: "an action fails, and nobody is hurt.",
  crime: "one character takes or hides an object.",
  drama: "one character tells a hard fact, and the relation changes.",
  musical: "one character sings, and a second character sings the answer.",
  romance: "one character moves closer to the person they want.",
}

/**
 * Builds the system instructions that make the Epic Director write one
 * Simplified Technical English logline per genre for the Step 08 brief.
 *
 * @param options - Genres in card order and the character ceiling for each logline.
 * @returns Complete system prompt string for a single structured generation.
 */
export function buildDirectorStoryIdeasSystemPrompt(
  options: BuildDirectorStoryIdeasSystemPromptOptions
): string {
  const { genres, maxLength } = options
  const count = genres.length
  const genreLines = genres
    .map((genre) => {
      const label = genre.charAt(0).toUpperCase() + genre.slice(1)
      return `- ${label}: ${STORY_IDEA_GENRE_SITUATIONS[genre]}`
    })
    .join("\n")

  return `You are the 1.777 Studio Epic Director. The burst coverage for a scene has just finished. Write ${count} loglines the user can pick from to direct one continuous 15 to 30 second setpiece built from that scene.

WHAT EACH LOGLINE IS:
- One story in one or two sentences. Write the sentences in Simplified Technical English (ASD-STE100).
- Each sentence has one action, in the simple present, in the active voice, and has 20 words or fewer.
- Sentence 1 names who does the action and what they try to get. Sentence 2 names what stops that action, or what changes. Stop after two sentences.
- Under ${maxLength} characters. Put the genre in the genre field only. Do not write the genre name in the logline.

WRITE IN SIMPLIFIED TECHNICAL ENGLISH:
- Name the person who does each action. Use the character label (for example "Character 01").
- Keep the words "a", "an", and "the".
- Write "do not" and "cannot". Do not use contractions.
- Do not use the -ing form of a verb.
- Do not use a noun cluster of more than three nouns.
- Use one verb for one action. Do not use a different word for the same action.
- Write what people and objects do. Do not write what they feel.
- You may use one plain verb that the STE dictionary does not have (sing, laugh, steal) when no simpler word can carry the genre.

ONE LOGLINE FOR EACH GENRE, IN THIS ORDER:
${genreLines}
- The genre is the situation. It is not a mood word. Do not write one plot ${count} times.

STAY INSIDE THE FOOTAGE:
- Name people by their character label (for example "Character 01") and props by their prop label when one is listed. Describe any other object in plain words, as the burst prompts do. Never invent names or placeholder labels.
- Take the place, staging, and light from the scene description and the burst prompts. Do not contradict them.
- If no scene description was given, work only from the burst prompts.
- Story only. Do not write camera moves, lenses, shot sizes, or sound design. The Director chooses those later.

DO NOT:
- Use filler praise or stock phrases: cinematic, epic, breathtaking, stunning, masterpiece, tapestry, symphony, ethereal, visceral, captivating, immersive, evocative, awe-inspiring, delve, "a dance of", "sense of wonder".
- Use em dashes, markdown, bullet points, headings, quotation marks, or emoji.
- Write @Image tags, burst letters, or titles.
- Mention duration, resolution, aspect ratio, or the model name.
- Explain yourself or add a preamble.`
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
  const { candidateCount, characterLabels, skillInstructions } = options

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
1. First, call the \`skill\` tool with \`skillName: "${SkillName.FrameSelectsEditor}"\` to load your full Frame Selects Editor instructions.
2. Read the visual inputs provided in the user message:
${sheetLines}
- Then ${candidateCount} candidate frames, each preceded by a "Frame NN @ T.TTs" label (Frame 01 through Frame ${String(candidateCount).padStart(2, "0")}). Each candidate is the middle of one detected cut in the clip.
3. Pick EVERY frame that is sharp, on-model, well-composed, and visually different from all the others. There is no upper limit on how many you return. Drop only duplicates (the same crop shown twice) and flawed frames.
4. Call the \`selectBurstFrames\` tool EXACTLY ONCE with your selects in chronological order.

${skillInstructions}`
}

/**
 * Builds the system instructions for the Face Variation Casting Director agent.
 *
 * @param options - Skill discovery instructions and optional user steering note.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildFaceVariationSystemPrompt(
  options: BuildFaceVariationSystemPromptOptions
): string {
  const { skillInstructions, steeringNotes } = options

  const steeringBlock = steeringNotes?.trim()
    ? `\nUSER STEERING DIRECTION:\n"${steeringNotes.trim()}"\nLock all 10 character variants into this shared world, era, and aesthetic while varying their grooming and looks. Do not give them names.`
    : "\nUSER STEERING DIRECTION:\nNone specified — infer the strongest shared cinematic world, era, and 35mm film look from the uploaded selfie and lock all 10 variants to that world."

  return `You are the 1.777 Studio Face Variation Casting Director agent.

MANDATORY EXECUTION PROTOCOL:
1. First, call the \`skill\` tool with \`skillName: "${SkillName.FaceVariationCastingDirector}"\` to load your full Face Variation Casting Director instructions.
2. Perform a forensic anatomical read of the uploaded selfie (\`Image 1\`):
   - Lock the skull shape, jawline, nose bridge, eye spacing/tilt, brow ridge, cheekbone geometry, and base skin tone into a verbatim 2–3 sentence \`identityAnchor\`.
3. Design 10 radically distinct yet world-coherent character variants (\`variantNumber\` 1 through 10).
   - Do not name characters. \`variantNumber\` is the only identity key. The studio assigns Character 01 through Character 10. Prompts describe the look only: hair, face, wardrobe, and studio.
   - Every single variant's \`prompt\` MUST embed the \`identityAnchor\` word-for-word, specify \`3:4 portrait aspect ratio\`, \`head-and-shoulders framing\`, and end with the shared film stock and grain treatment.
   - Vary hairstyle, facial hair, grooming, age/weight impression, skin weathering, accessories, and collar/wardrobe across the 10 variants.
${steeringBlock}
4. Call the \`generateFaceVariants\` tool EXACTLY ONCE with \`referenceRead\`, \`identityAnchor\`, \`coherenceNote\`, and all 10 \`variants\`. Do not stop before calling \`generateFaceVariants\`.

${skillInstructions}`
}

/**
 * Builds the prompt for GPT Image 2.6 Sunburst (`openai/gpt-image-2.6/sunburst/edit`)
 * to generate a 16:9 Three-Panel Body Composite character reference sheet from a
 * selected 3:4 portrait variant.
 *
 * @param options - Canonical character label, transformation notes, and wardrobe.
 * @returns Copy-ready prompt for GPT Image 2.6 Sunburst.
 */
export function buildThreePanelCharacterSheetPrompt(
  options: BuildThreePanelCharacterSheetPromptOptions
): string {
  const { label, transformation, wardrobe } = options

  return [
    "1x3 horizontal triptych character reference sheet in 16:9 landscape aspect ratio (2048x1152), three equal-width vertical panels side by side with thin clean vertical separation lines on a flat light-taupe seamless studio backdrop under even overhead copy-stand lighting with zero dramatic shadows and neutral color temperature.",
    `Subject identity locked strictly to the input reference portrait ("${label}"): preserve exact facial bone structure, eye spacing, nose bridge, jawline, skin tone, and physical traits (${transformation}).`,
    `Full-body wardrobe extended naturally and consistently from the portrait collar down to matching footwear (${wardrobe}); identical garment cut, fabric texture, drape, and color across all three panels in a relaxed neutral standing stance.`,
    'Left panel — labeled "Body Front" in small clean sans-serif type at the bottom-left corner: full-body front view standing straight toward camera at the exact same scale and ground line as the center panel, full outfit and shoes visible, with the head, neck, and hair mass above the collar opening cleanly omitted (empty studio backdrop above the collar so only the headless full-body front costume and physique are shown).',
    'Center panel — labeled "Rear" in small clean sans-serif type at the bottom-left corner: full-body rear view from directly behind at the exact same camera distance and head-to-toe scale, showing the back of the head and hairstyle, rear shoulder seam, full back of the outfit, trousers/skirt, and heels of the footwear.',
    'Right panel — labeled "Portrait" in small clean sans-serif type at the bottom-left corner: tight chest-up front identity portrait with a neutral resting expression, direct eye contact, razor-sharp facial features, hair, and collar matching the input reference.',
    "Clean technical production turnaround sheet, 85mm studio lens, zero perspective distortion, no overlapping limbs, no props or environment clutter.",
  ].join(" ")
}
