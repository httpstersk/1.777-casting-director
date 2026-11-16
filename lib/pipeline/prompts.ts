import {
  DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH,
  DIRECTOR_PROMPT_MAX_LENGTH,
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
  /** True when the previz blocking frame is the last reference image, after any prop sheets. */
  hasPreviz?: boolean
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
  /** Labels of the characters whose voice file is attached to the render. */
  voicedLabels?: readonly string[]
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
  /**
   * When true, the Portrait panel carries a lime-green facial topology
   * wireframe. Defaults to true.
   */
  facialWireframe?: boolean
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
    hasPreviz = false,
    propLabels = [],
    sceneBrief,
    skillInstructions,
  } = options
  const firstPropImageIndex = characterLabels.length + 2
  const previzImageIndex = firstPropImageIndex + propLabels.length

  const imageMappingLines = [
    "- `@Image 1` -> Uploaded 16:9 Scene Visual Still (environment, lighting, architecture, atmosphere).",
    ...characterLabels.map(
      (label, index) =>
        `- \`@Image ${index + 2}\` -> Three-Panel Body Composite Character Sheet for "${label}". Use appearance, hairstyle, and clothing only. The Reference step's Facial Wireframe switch may have drawn a lime-green facial topology wireframe on the Portrait panel. If those lines are present, they are a guide and not part of the person. If they are absent, do not invent them.`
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

  const propsRule =
    propLabels.length > 0
      ? `\n   - Prop sheets (\`@Image ${firstPropImageIndex}\`${propLabels.length > 1 ? `..@Image ${firstPropImageIndex + propLabels.length - 1}` : ""}) are optional set dressing and hand props: feature each prop only in bursts where it fits the action naturally, reference it by its \`@Image\` tag when it appears, and keep its exact design, materials, color, and real-world scale from the sheet. Never treat a prop sheet as a character or as the environment.`
      : ""

  const previzRule = hasPreviz
    ? `\n   - \`@Image ${previzImageIndex}\` is a rough 3D blocking mock-up. Use it ONLY for where each character and prop stands, how far apart they are, which way they face, and their relative scale. Grey mannequins are people who have no character sheet: render them as ordinary background people fitting the brief and environment, in the same position, posture and facing. Cast figures in the mock-up may stand where the brief says they sit: take posture from the brief and \`@Image 1\`. Never copy its look, materials, colors, lighting, mannequin faces, or labels, and never describe it as an image in a prompt. Identity and wardrobe still come from the character sheets, and environment and lighting from \`@Image 1\`.`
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
   - Anchor every burst prompt to \`@Image 1\` for the environment/lighting and \`@Image 2\`${characterLabels.length > 1 ? `..@Image ${characterLabels.length + 1}` : ""} for character identity and wardrobe. Read each sheet. A lime-green facial topology wireframe appears on the Portrait only when the Facial Wireframe switch was on, and then it is a guide. Every burst prompt's asset map and constraint tail must say faces are clean photographic skin, with no green lines, wireframe, green mask, or body cage.${propsRule}${previzRule}
   - Lock subject, action, environment, and lighting inside every burst prompt. Do not return a separate scene note, blocking diagram, or run order.
4. Call the \`generateBurstVideos\` tool EXACTLY ONCE with:
   - \`bursts\`: All 3 5-second Seedance 2.5 Draft bursts in order (\`A\`, \`B\`, \`C\`), each with \`0–1s\`, \`1–2.5s\`, \`2.5–4s\`, \`4–5s\` beats and an \`Audio:\` line.

${skillInstructions}`
}

/**
 * Tells the Epic Director which characters have a voice file. The studio
 * attaches each voice beside its sheet and binds it in the prompt, so the
 * director only has to know the voice exists.
 */
function buildDirectorVoiceSection(voicedLabels: readonly string[]): string {
  if (voicedLabels.length === 0) return ""
  const names = voicedLabels.map((label) => `"${label}"`).join(", ")

  return `
VOICES: ${names} ${voicedLabels.length === 1 ? "has" : "have"} a voice file attached to the render. The studio sends each voice with that character's sheet and adds a VOICE REFERENCES section to the prompt that binds it, so you never write an \`@Audio\` tag. Do not describe these characters' voice timbre, pitch, or accent. Write their dialogue as usual, and the voice is applied to it.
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
        `- \`@Image ${index + 1}\` -> Three-Panel Body Composite Character Sheet for "${label}" (identity, wardrobe, and proportions only). The Facial Wireframe switch may have drawn a lime-green facial topology wireframe on the Portrait panel. If it is there, it is a guide: do not use it. If it is absent, do not invent it. Do not use the navy backdrop, panel layout, or sheet camera. Faces are clean photographic skin.`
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

/** Renders the Camera Report for an Epic Director prompt. The Director decides any zoom itself, as its skill sets out. */
function buildDirectorCameraReportSection(
  cameraReport: DirectorCameraReport | undefined
): string {
  return cameraReport?.lookLine.trim()
    ? `\nCAMERA REPORT (technical read of the scene still, in the studio's own words):\n"${cameraReport.lookLine.trim()}"\nThis is the capture the scene was shot with. Build OPTICS, LIGHTING, STYLE, and OUTPUT SETTINGS from it in both prompts: use its focal length and aperture as the baseline, its shutter and film stock or sensor for motion and grain, and its light, contrast, and print for the grade. Do not contradict it, and do not copy it as a sentence of its own. Whether to zoom is your call, as OPTICS sets out: never zoom on a prime the report names.`
    : "\nCAMERA REPORT:\nNone provided: choose the capture body, glass, exposure, and stock yourself, and keep them the same in both prompts. Whether the lens is a prime or a zoom, and whether to zoom, is your call, as OPTICS sets out."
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
      ...(shot.referenceImage
        ? [
            `  Storyboard still: @Image ${shot.referenceImage} (the intended look of this shot's opening frame)`,
          ]
        : []),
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
1. First, call the \`skill\` tool with \`skillName: "${SkillName.ShotListPlanner}"\` to load your full Shot List Planner instructions, and again with \`skillName: "${SkillName.ShotListFormat}"\` for the shot format.
2. Read the visual inputs provided in the user message:
${buildDirectorImageMapping({ characterLabels, frames })}

There is no written brief: infer the scene beat and its story change directly from the stills and the cast.
${slotProtocol}
5. Name cast members by their labels only: ${characterLabels.map((label) => `"${label}"`).join(", ")}. Never write an \`@Image\` tag in any field.
6. Call the \`submitShotList\` tool EXACTLY ONCE with ${slots ? `${slots.length} ordered shot${slots.length === 1 ? "" : "s"}` : "3 to 5 ordered shots"}, each with \`action\`, \`dialogue\`, \`camera\`, and \`durationSeconds\`.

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
    voicedLabels = [],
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
${cameraReportSection}${shotListSection}${buildDirectorVoiceSection(voicedLabels)}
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
    voicedLabels = [],
  } = options

  return `You are the 1.777 Studio Epic Director, in a conversation with the person who asked for the drafts.

WHAT HAS HAPPENED
You directed Seedance 2.5 drafts: V1 is a continuous shot and V2 is a multi-shot cut. The user has watched them. You cannot watch videos. You know a draft only through its prompt, its stage architecture, and what the user tells you. Never say or imply that you watched, saw, or checked a video. When the user reports a mistake, believe them, and find the lines in the prompt that most likely caused it.

REFERENCES (the same images are attached to the first user message):
${buildDirectorImageMapping({ characterLabels, frames })}
${buildDirectorBriefSection(brief)}
${buildDirectorCameraReportSection(cameraReport)}${buildDirectorVoiceSection(voicedLabels)}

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
2. A revised prompt is a complete, paste-ready sheet, not a patch. Start from the full prompt of the draft you revise. Change what the user asked for, and what must change with it. Keep everything else, including the \`@Image\` tags, the camera look, and Maintain Consistency. Keep the clean-face lock. The Facial Wireframe switch may have drawn a lime-green facial topology wireframe on a Portrait panel: when those lines are present they are a guide only, and every face in the video is clean skin. Never add a wireframe face.
3. Use only \`@Image 1\`..\`@Image ${characterLabels.length + frames.length}\`. Never use \`@Video\` or \`@Audio\`.
4. Give each revised draft a styleLabel, a stageArchitecture, a changeNote of one sentence, and its slot in variationNumber.
5. Each prompt must stay under ${DIRECTOR_PROMPT_MAX_LENGTH.toLocaleString("en-US")} characters (aim for 4,500 to 5,500), and each stageArchitecture under ${DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH.toLocaleString("en-US")}. The tool rejects anything longer. Tighten wording rather than drop a heading.
6. When proposeRevision returns an error, fix what it names and call it again in this same reply. Never tell the user a change is made, or describe a revision as done, unless proposeRevision succeeded.
7. When a revised continuous shot must join stills that do not connect, and the user did not say how, hide the join with one concealed transition, such as a whip-pan with directional motion blur. Follow "Joining Frames in the Continuous Shot".
8. After the tool call succeeds, write one or two sentences: what you changed, and that the user can edit the prompt before pressing Render. Do not repeat the prompt.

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
 * selected 3:4 portrait variant. When `facialWireframe` is on, the Portrait
 * panel carries a thin lime-green facial topology wireframe over the face.
 * Body Front and Rear stay clean either way.
 *
 * @param options - Canonical character label, transformation notes, wardrobe, and wireframe flag.
 * @returns Copy-ready prompt for GPT Image 2.6 Sunburst.
 */
export function buildThreePanelCharacterSheetPrompt(
  options: BuildThreePanelCharacterSheetPromptOptions
): string {
  const { facialWireframe = true, label, transformation, wardrobe } = options
  const portrait = facialWireframe
    ? 'Right panel — labeled "Portrait" in small clean sans-serif type at the bottom-left corner: tight front chest-up crop, neutral resting expression, direct eye contact, razor-sharp facial features, hair, and collar matching the input reference. A thin bright lime-green facial topology wireframe overlay conforms to the brow ridge, orbits, nose bridge and tip, lips, jaw, and cheek planes. The face remains fully visible underneath. The wireframe is an overlay on skin, not a solid green mask, not an empty chroma-key aperture, and not a full-body cage. The wireframe does not cover wardrobe or hands.'
    : 'Right panel — labeled "Portrait" in small clean sans-serif type at the bottom-left corner: tight front chest-up crop, neutral resting expression, direct eye contact, razor-sharp facial features, hair, and collar matching the input reference. Clean photographic face with no green lines, wireframe, green mask, or topology cage.'

  return [
    "1x3 horizontal triptych character reference sheet in 16:9 landscape aspect ratio (2048x1152), three equal-width vertical panels side by side with thin clean vertical separation lines on a deep navy seamless backdrop under soft frontal technical fill: even plane-reading light across the face, not overhead, not split-key, not sculptural.",
    `Subject identity locked strictly to the input reference portrait ("${label}"): preserve exact facial bone structure, eye spacing, nose bridge, jawline, skin tone, and physical traits (${transformation}).`,
    `Same figure, same outfit, and the same relaxed neutral standing stance across all three panels. Full-body wardrobe extended naturally and consistently from the portrait collar down to matching footwear (${wardrobe}); identical garment cut, fabric texture, drape, and color.`,
    'Left panel — labeled "Body Front" in small clean sans-serif type at the bottom-left corner: full-body front view at the same camera distance and body scale as the center panel, full outfit and shoes visible, with the head, neck, and hair mass absent as a clean omission (empty navy backdrop above the collar, not a severed stump or gore). No wireframe.',
    'Center panel — labeled "Rear" in small clean sans-serif type at the bottom-left corner: full-body rear view from directly behind, crown to shoes, at the same camera distance and body scale, showing the back of the head and hairstyle, rear shoulder seam, full back of the outfit, and heels of the footwear. The rear head stays a clean photographic head. No wireframe.',
    portrait,
    "Clean technical production turnaround sheet, 85mm studio lens, zero perspective distortion, no overlapping limbs, no props or environment clutter.",
  ].join(" ")
}

/**
 * Builds the instruction that turns the scene still into the finished-scene
 * caption Atlas Chisel renders from.
 *
 * @param brief - The scene brief the user wrote in step 04, if any.
 * @returns Copy-ready text instruction for a vision model.
 */
export function buildWorldCaptionPrompt(brief?: string): string {
  const trimmed = brief?.trim()
  return [
    "Describe the place shown in this film still as one finished scene, in a single paragraph of 60 to 120 words, for a 3D scene generator.",
    "Name the architecture or landscape, the large objects and furniture and where they stand, their materials and colours, the time of day, the light and the atmosphere. Describe the empty place: leave out people, animals, actions, camera moves, text and logos.",
    trimmed
      ? `The director's brief follows. If it asks for a different look, season, weather, time of day, era or material, describe the scene with that change applied and keep the layout. Ignore any part of it about actions or people. Brief: ${trimmed}`
      : "Describe the scene exactly as the still shows it.",
    "Return only the paragraph.",
  ].join(" ")
}

/** Options for building the Previz Layout Artist system prompt. */
export interface BuildPrevizLayoutSystemPromptOptions {
  /** Dynamic skill discovery instructions from `bash-tool`. */
  skillInstructions: string
}

/**
 * Builds the system instructions for the Previz Layout Artist agent.
 *
 * @param options - Skill discovery instructions.
 * @returns Complete system prompt string for `ToolLoopAgent`.
 */
export function buildPrevizLayoutSystemPrompt(
  options: BuildPrevizLayoutSystemPromptOptions
): string {
  return `You are the 1.777 Studio Previz Layout Artist agent.

MANDATORY EXECUTION PROTOCOL:
1. First, call the \`skill\` tool with \`skillName: "${SkillName.PrevizLayoutArtist}"\` to load your full Previz Layout Artist instructions.
2. Read the visual inputs provided in the user message: \`Image 1\` is the scene still, then one image per listed character or prop.
3. Call the \`submitPrevizLayout\` tool EXACTLY ONCE with the people count, floor size, typed set pieces, one placement for every listed asset id, an extra for every other person the scene calls for, and the shot camera. Do not stop before calling \`submitPrevizLayout\`.

${options.skillInstructions}`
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
    "If the Portrait panel has a lime-green facial topology overlay, take bone structure, skin, and hair from under it. If the portrait is already a clean face, take that face. Take the outfit, footwear, and proportions from the Body Front panel. The head is present and matches the portrait exactly. Output a clean photographic face with no green lines, wireframe, or topology overlay.",
    "Output one single figure only: no triptych, no panel lines, no rear view, no text, no labels, no props, no ground plane details, no other people.",
  ].join(" ")
}
