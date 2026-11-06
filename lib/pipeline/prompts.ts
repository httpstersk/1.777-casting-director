import {
  DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH,
  DIRECTOR_PROMPT_MAX_LENGTH,
  type DirectorStoryIdeaGenre,
  SkillName,
} from "./constants"
import type {
  DirectorCameraReport,
  DirectorFrameRef,
  ShotListItem,
} from "./types"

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
  /** Optional Camera Report read from the scene still. */
  cameraReport?: DirectorCameraReport
  /** Ordered character labels corresponding to `@Image 1..N`. */
  characterLabels: readonly string[]
  /** Target duration in seconds applied to every variation. */
  durationSeconds: number
  /** Ordered selected stills corresponding to `@Image N+1..`. */
  frames: readonly Pick<
    DirectorFrameRef,
    "burstId" | "caption" | "timestampSeconds"
  >[]
  /** Optional user-edited shot list that drives the multi-shot cut (V2) only. */
  shotList?: readonly ShotListItem[]
  /** Dynamic skill discovery instructions from `bash-tool`. */
  skillInstructions: string
}

/** Options for building the Shot List Planner system prompt. */
export interface BuildShotListPlannerSystemPromptOptions {
  /** Optional creative brief from the user. */
  brief?: string
  /** Ordered character labels corresponding to `@Image 1..N`. */
  characterLabels: readonly string[]
  /** Target total duration of the shots, in seconds. */
  durationSeconds: number
  /** Ordered selected stills corresponding to `@Image N+1..`. */
  frames: readonly Pick<
    DirectorFrameRef,
    "burstId" | "caption" | "timestampSeconds"
  >[]
  /** Dynamic skill discovery instructions from `bash-tool`. */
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
export interface BuildDirectorChatSystemPromptOptions
  extends BuildEpicDirectorSystemPromptOptions {
  /** Every take so far, original run first. */
  takes: readonly DirectorChatTakeContext[]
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

/** Options for building the Scene Camera Analyst system prompt. */
export interface BuildSceneCameraAnalystSystemPromptOptions {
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
        `- \`@Image ${index + 1}\` -> Three-Panel Body Composite Character Sheet for "${label}" (identity, wardrobe, and proportions only).`
    ),
    ...frames.map(
      (frame, index) =>
        `- \`@Image ${firstFrameImageIndex + index}\` -> Still from Burst ${frame.burstId} at ${frame.timestampSeconds.toFixed(1)}s: "${frame.caption}" (environment, lighting, composition, and mood).`
    ),
  ].join("\n")
}

/** Renders the user's concept brief for an Epic Director prompt. */
function buildDirectorBriefSection(brief: string | undefined): string {
  return brief?.trim()
    ? `\nUSER BRIEF:\n"${brief.trim()}"\nBuild both videos around this intent.`
    : "\nUSER BRIEF:\nNo explicit brief provided: infer the scene beat and its story change directly from the stills and the cast."
}

/** Renders the Camera Report and its lens rule for an Epic Director prompt. */
function buildDirectorCameraReportSection(
  cameraReport: DirectorCameraReport | undefined
): string {
  return cameraReport?.lookLine.trim()
    ? `\nCAMERA REPORT (technical read of the scene still, in the studio's own words):\n"${cameraReport.lookLine.trim()}"\nThis is the capture the scene was shot with. Build OPTICS, LIGHTING, STYLE, and OUTPUT SETTINGS from it in both prompts: use its focal length and aperture as the baseline, its shutter and film stock or sensor for motion and grain, and its light, contrast, and print for the grade. Do not contradict it, and do not copy it as a sentence of its own.\n${
        cameraReport.zoomLens
          ? "LENS TYPE: zoom. A zoom lens was detected, so zoom moves are allowed. The continuous shot may make at most one slow, eased zoom stated with start and end focal length, speed, ease in, and ease out. In the multi-shot cut, a shot may zoom instead of making a camera move. Never zoom on a cut."
          : "LENS TYPE: prime. Keep a fixed focal length inside every shot. Never zoom."
      }`
    : "\nCAMERA REPORT:\nNone provided: choose the capture body, glass, exposure, and stock yourself, and keep them the same in both prompts. Use a prime lens and never zoom."
}

/** Renders the user's shot list for an Epic Director prompt; it binds the multi-shot cut only. */
function buildDirectorShotListSection(
  shotList: readonly ShotListItem[] | undefined,
  durationSeconds: number
): string {
  if (!shotList || shotList.length === 0) return ""

  let elapsed = 0
  const lines = shotList.map((shot, index) => {
    const start = elapsed
    elapsed += shot.durationSeconds
    return [
      `Shot ${index + 1} (${start}s to ${elapsed}s, ${shot.durationSeconds}s)`,
      `  Action: ${shot.action}`,
      `  Dialogue: ${shot.dialogue.trim() || "none"}`,
      `  Camera: ${shot.camera}`,
    ].join("\n")
  })

  return `\nSHOT LIST (written or edited by the user, ${shotList.length} shots, ${elapsed}s in total):\n${lines.join("\n")}\nThis list drives ONLY the multi-shot cut (\`videos[1]\`): one setup per shot, in this order, with these durations, actions, dialogue lines, and cameras. Follow "Shot List (Optional)" in the skill and load \`${SkillName.ShotListFormat}\`. The continuous shot (\`videos[0]\`) ignores this list and follows the brief.${
    elapsed === durationSeconds
      ? ""
      : `\nThe list totals ${elapsed}s but the target is ${durationSeconds}s. Keep every shot, in order, and stretch or trim the durations of the last shots so the multi-shot cut sums to exactly ${durationSeconds}s, with none under 3s.`
  }`
}

/**
 * Builds the system instructions for the Shot List Planner agent.
 *
 * @param options - Character labels, selected stills, duration, optional brief, and skill instructions.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildShotListPlannerSystemPrompt(
  options: BuildShotListPlannerSystemPromptOptions
): string {
  const { brief, characterLabels, durationSeconds, frames, skillInstructions } =
    options

  return `You are the 1.777 Studio Shot List Planner agent.

MANDATORY EXECUTION PROTOCOL:
1. First, call the \`skill\` tool with \`skillName: "${SkillName.ShotListPlanner}"\` to load your full Shot List Planner instructions, and again with \`skillName: "${SkillName.ShotListFormat}"\` for the shot format.
2. Read the visual inputs provided in the user message:
${buildDirectorImageMapping({ characterLabels, frames })}
${brief?.trim() ? `\nUSER BRIEF:\n"${brief.trim()}"\nThe brief sets the story. The stills set what can be shown.` : "\nUSER BRIEF:\nNo explicit brief provided: infer the scene beat and its story change directly from the stills and the cast."}
3. THE SELECTED STILLS ARE THE COVERAGE. The user chose exactly these ${frames.length} still${frames.length === 1 ? "" : "s"} for this draft, in this order, and may have changed the selection since an earlier draft. Plan from these stills only. Each shot's place, light, framing, and subject placement come from a still it is based on, and every still is used by at least one shot where the shot count allows. Do not carry over assumptions from any earlier list.
4. TARGET DURATION: ${durationSeconds} seconds. The shots' \`durationSeconds\` sum to exactly ${durationSeconds}, and no shot is shorter than 3 seconds.
5. Name cast members by their labels only: ${characterLabels.map((label) => `"${label}"`).join(", ")}. Never write an \`@Image\` tag in any field.
6. Call the \`submitShotList\` tool EXACTLY ONCE with 3 to 5 ordered shots, each with \`action\`, \`dialogue\`, \`camera\`, and \`durationSeconds\`.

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
  const {
    brief,
    cameraReport,
    characterLabels,
    durationSeconds,
    frames,
    shotList,
    skillInstructions,
  } = options
  const imageMappingLines = buildDirectorImageMapping({
    characterLabels,
    frames,
  })
  const briefSection = buildDirectorBriefSection(brief)
  const cameraReportSection = buildDirectorCameraReportSection(cameraReport)
  const shotListSection = buildDirectorShotListSection(
    shotList,
    durationSeconds
  )

  return `You are the 1.777 Studio Epic Director agent.

MANDATORY EXECUTION PROTOCOL:
1. First, call the \`skill\` tool with \`skillName: "${SkillName.SeedanceEpicDirector}"\` to load your full Epic Director instructions.
2. Read the visual inputs provided in the user message:
${imageMappingLines}
${briefSection}
${cameraReportSection}${shotListSection}
3. TARGET DURATION: ${durationSeconds} seconds for both videos. The Action beats of each prompt sum to exactly ${durationSeconds} seconds.
4. Reference every cast member as \`Name: @Image N\` using their sheet tag, and anchor environment, lighting, and composition to the stills' \`@Image\` tags the same way. Never invent \`@Image\` numbers outside \`@Image 1\`..\`@Image ${characterLabels.length + frames.length}\`, and never use \`@Video\` or \`@Audio\`.
5. Write exactly 2 prompts: \`videos[0]\` is the continuous shot and \`videos[1]\` is the multi-shot cut. Then call the \`generateDirectorVideos\` tool EXACTLY ONCE with both in \`videos\`, each with a \`styleLabel\`, a \`stageArchitecture\`, and a complete \`prompt\`.
6. When the stills do not connect and the brief does not say how to join them, hide each join in the continuous shot with one concealed transition, such as a whip-pan with directional motion blur. Follow "Joining Frames in the Continuous Shot".

${skillInstructions}`
}

/** Renders the takes for the chat prompt: full prompts for the latest version of each slot, beats only for older ones. */
function buildDirectorChatTakesSection(
  takes: readonly DirectorChatTakeContext[]
): string {
  const latestTakeBySlot = new Map<number, number>()
  for (const take of takes) {
    for (const video of take.videos) {
      latestTakeBySlot.set(
        video.variationNumber,
        Math.max(
          latestTakeBySlot.get(video.variationNumber) ?? 0,
          take.takeNumber
        )
      )
    }
  }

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
    durationSeconds,
    frames,
    skillInstructions,
    takes,
  } = options

  return `You are the 1.777 Studio Epic Director, in a conversation with the person who asked for the drafts.

WHAT HAS HAPPENED
You directed Seedance 2.5 drafts: V1 is a continuous shot and V2 is a multi-shot cut. The user has watched them. You cannot watch videos. You know a draft only through its prompt, its stage architecture, and what the user tells you. Never say or imply that you watched, saw, or checked a video. When the user reports a mistake, believe them, and find the lines in the prompt that most likely caused it.

REFERENCES (the same images are attached to the first user message):
${buildDirectorImageMapping({ characterLabels, frames })}
${buildDirectorBriefSection(brief)}
${buildDirectorCameraReportSection(cameraReport)}

DURATION: ${durationSeconds} seconds for every draft. The Action beats of a revised prompt still sum to exactly ${durationSeconds} seconds.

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
1. Before your first proposeRevision call in this conversation, call the \`skill\` tool with \`skillName: "${SkillName.SeedanceEpicDirector}"\` and follow its prompt format.
2. A revised prompt is a complete, paste-ready sheet, not a patch. Start from the full prompt of the draft you revise. Change what the user asked for, and what must change with it. Keep everything else, including the \`@Image\` tags, the camera look, and Maintain Consistency.
3. Use only \`@Image 1\`..\`@Image ${characterLabels.length + frames.length}\`. Never use \`@Video\` or \`@Audio\`.
4. Give each revised draft a styleLabel, a stageArchitecture, a changeNote of one sentence, and its slot in variationNumber.
5. Each prompt must stay under ${DIRECTOR_PROMPT_MAX_LENGTH.toLocaleString("en-US")} characters (aim for 4,500 to 5,500), and each stageArchitecture under ${DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH.toLocaleString("en-US")}. The tool rejects anything longer. Tighten wording rather than drop a heading.
6. When proposeRevision returns an error, fix what it names and call it again in this same reply. Never tell the user a change is made, or describe a revision as done, unless proposeRevision succeeded.
7. When a revised continuous shot must join stills that do not connect, and the user did not say how, hide the join with one concealed transition, such as a whip-pan with directional motion blur. Follow "Joining Frames in the Continuous Shot".
8. After the tool call succeeds, write one or two sentences: what you changed, and that the user can edit the prompt before pressing Render. Do not repeat the prompt.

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
 * Simplified Technical English logline per genre for the Step 09 brief.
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
1. First, call the \`skill\` tool with \`skillName: "${SkillName.SceneCameraAnalyst}"\` to load your full Scene Camera Analyst instructions.
2. Read the visual input provided in the user message: \`Image 1\` is the uploaded scene still. Report how it was captured, never what it shows.
3. Call the \`submitCameraReport\` tool EXACTLY ONCE with every field filled and a \`lookLine\` that agrees with them. Do not stop before calling \`submitCameraReport\`.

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
