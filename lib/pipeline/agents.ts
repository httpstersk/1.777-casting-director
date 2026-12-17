import { sanitizePrevizLayout } from "@/lib/previz/layout"
import { padTwoDigits } from "@/lib/utils"

import {
  loadAgentSkillToolkit,
  runToolAgent,
  toImageParts,
} from "./agent-runner"
import { resolveBurstReferenceImages } from "./burst-references"
import {
  type AgentProviderId,
  BURST_DEFINITIONS,
  type BurstVideoResolution,
  type CastingVividness,
  DEFAULT_CASTING_VIVIDNESS,
  type ImageModelId,
  normalizeBurstIds,
  resolveCharacterLabel,
  resolveVideoModelOption,
  SkillName,
  ToolName,
  type VideoModelId,
} from "./constants"
import { resolveDirectorReferences } from "./director-references"
import type {
  BurstStreamEvent,
  CastingStreamEvent,
  DirectorStreamEvent,
  EmitEvent,
} from "./events"
import { extractCandidateFrames } from "./frame-extraction"
import { resolveMediaToDataUri } from "./media-storage"
import { briefDisablesStoryboard } from "./shot-slots"
import {
  buildBurstShootingSystemPrompt,
  buildEpicDirectorSystemPrompt,
  buildFaceVariationSystemPrompt,
  buildFrameSelectsSystemPrompt,
  buildPrevizLayoutSystemPrompt,
  buildSceneCameraAnalystSystemPrompt,
  buildShotListPlannerSystemPrompt,
  describeCastingVividness,
  resolveDirectorSkillName,
} from "./prompts"
import {
  createGenerateBurstVideosTool,
  createGenerateDirectorVideosTool,
  createGenerateFaceVariantsTool,
  createSelectBurstFramesTool,
  createSubmitCameraReportTool,
  createSubmitPrevizLayoutTool,
  createSubmitShotListTool,
} from "./tools"
import type { SubmitPrevizLayoutInput } from "./schemas"
import type {
  BurstCharacterSheetRef,
  BurstId,
  DirectorCastRef,
  BurstFrameSelect,
  BurstPropSheetRef,
  BurstVideoInputItem,
  BurstVideosBatchOutput,
  DirectorCameraReport,
  DirectorFrameRef,
  DirectorVideosBatchOutput,
  FaceVariantsBatchOutput,
  PrevizLayout,
  PrevizLayoutSubject,
  SceneCameraReport,
  ShotListDraft,
  ShotListItem,
} from "./types"

/** Options for running the Burst Shooting Director agent. */
export interface RunBurstShootingDirectorAgentOptions {
  /** Optional abort signal to cancel the agent and its video jobs. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Ordered burst method IDs requested for this run (`A`–`F`). Defaults to Framing (`E`). */
  burstIds?: readonly BurstId[]
  /** Selected characters' generated 16:9 Three-Panel Body Composite sheets. */
  characterSheets: readonly {
    label: string
    sheetImageUrl: string
    variantNumber: number
  }[]
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<BurstStreamEvent>
  /** Previz blocking frame, referenced after the prop sheets. */
  previzImage?: string
  /** Optional included prop sheets, referenced after the character sheets. */
  propSheets?: readonly BurstPropSheetRef[]
  /** Output resolution for generated burst clips (`480p`, `720p`, `1080p`, or `4k`). */
  resolution?: BurstVideoResolution
  /** Optional scene description or dramatic action brief. */
  sceneBrief?: string
  /** Data URI or public URL of the uploaded 16:9 Scene Visual Still (`@Image 1`). */
  sceneStillDataUri: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model for rendering burst clips. Defaults to Seedance 2.5. */
  videoModel?: VideoModelId
}

/** Options for running the Epic Director agent. */
export interface RunEpicDirectorAgentOptions {
  /** Optional abort signal to cancel the agent and its video jobs. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Optional creative brief from the user. */
  brief?: string
  /** Optional Camera Report read from the scene still, possibly edited by the user. */
  cameraReport?: DirectorCameraReport
  /** Selected characters' sheets, each with its voice when one is set. */
  characterSheets: readonly DirectorCastRef[]
  /** Setpiece duration in seconds applied to every variation. */
  durationSeconds: number
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<DirectorStreamEvent>
  /** Selected Step 08 stills, referenced after the character sheets. */
  frames: readonly DirectorFrameRef[]
  /** Save the JSON + TXT prompts without rendering videos. */
  promptsOnly?: boolean
  /** Optional Step 09 shot list. It drives the multi-shot cut only. */
  shotList?: readonly ShotListItem[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model for rendering Director clips. Defaults to Seedance 2.5. */
  videoModel?: VideoModelId
}

/** Options for running the Shot List Planner agent. */
export interface RunShotListPlannerAgentOptions {
  /** Optional abort signal to cancel the agent. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Selected characters' generated 16:9 Three-Panel Body Composite sheets. */
  characterSheets: readonly BurstCharacterSheetRef[]
  /** Target total duration of the shots in seconds. */
  durationSeconds: number
  /** Selected Step 08 stills, referenced after the character sheets. */
  frames: readonly DirectorFrameRef[]
  /** Slot mode: one entry per frame. The planner writes one shot per slot and keeps its duration. */
  slots?: readonly {
    durationSeconds: number
    locked?: { action: string; camera: string; dialogue: string }
  }[]
}

/** Options for running the Scene Camera Analyst agent. */
export interface RunSceneCameraAnalystAgentOptions {
  /** Optional abort signal to cancel the agent. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Data URI or public URL of the uploaded Scene Visual Still (`Image 1`). */
  sceneStillDataUri: string
}

/** Options for running the Previz Layout Artist agent. */
export interface RunPrevizLayoutAgentOptions {
  /** Optional abort signal to cancel the agent. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Optional scene description or dramatic action brief. */
  sceneBrief?: string
  /** Data URI or public URL of the uploaded Scene Visual Still (`Image 1`). */
  sceneStillDataUri: string
  /** Every character and prop to place, each with its reference image. */
  subjects: readonly PrevizLayoutSubject[]
}

/** Options for running the Face Variation Casting Director agent. */
export interface RunFaceVariationCastingAgentOptions {
  /** Optional abort signal to cancel the agent and its image jobs. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<CastingStreamEvent>
  /** Image model for the 10 portraits. Defaults to Nano Banana 3. */
  imageModel?: ImageModelId
  /** Data URI or public URL of the uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional 1-line creative direction or world/era steering note. */
  steeringNotes?: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Vividness / avant-gardeness tier controlling facial features, wardrobe, and (at extreme) accessories. */
  vividness?: CastingVividness
  /** Optional clothing/wardrobe reference image URLs or data URIs (`Image 2..K`). */
  wardrobeImages?: readonly string[]
  /** Optional text note describing the wardrobe all variants should wear. */
  wardrobeNotes?: string
}

/**
 * Runs the Burst Shooting Director agent (`ToolLoopAgent`),
 * loading `.skills/burst-shooting-director/SKILL.md` via `bash-tool` + `just-bash`
 * and generating the requested 5-second Seedance 2.5 Draft burst videos (`A`–`F`).
 *
 * @param options - Scene visual still, character sheets, requested burst IDs, optional scene brief, and optional `emit`.
 * @returns The generated 5-second burst videos.
 */
export async function runBurstShootingDirectorAgent(
  options: RunBurstShootingDirectorAgentOptions
): Promise<BurstVideosBatchOutput> {
  const {
    abortSignal,
    burstIds,
    characterSheets,
    emit,
    previzImage,
    propSheets = [],
    sceneBrief,
    sceneStillDataUri,
  } = options

  const requestedBurstIds = normalizeBurstIds(burstIds)
  const requestedBurstDefs = requestedBurstIds.map((id) =>
    BURST_DEFINITIONS.find((def) => def.burstId === id)!
  )
  const burstCount = requestedBurstDefs.length
  const burstNoun = burstCount === 1 ? "burst" : "bursts"

  emit?.({
    message:
      propSheets.length > 0
        ? "Burst Shooting Director is reading scene still, character sheets & props…"
        : "Burst Shooting Director is reading scene still & character sheets…",
    type: "status",
  })

  const [
    {
      previzDataUri: resolvedPrevizDataUri,
      propDataUris: resolvedPropDataUris,
      sceneStillDataUri: resolvedSceneStillDataUri,
      sheetDataUris: resolvedSheetDataUris,
    },
    { instructions, tools: skillTools },
  ] = await Promise.all([
    resolveBurstReferenceImages({
      characterSheets,
      previzImage,
      propSheets,
      sceneStillDataUri,
    }),
    loadAgentSkillToolkit(),
  ])

  const characterLabels = characterSheets.map((sheet) =>
    resolveCharacterLabel(sheet.variantNumber, sheet.label)
  )

  const propLabels = propSheets.map((prop) => prop.label)
  const firstPropImageIndex = resolvedSheetDataUris.length + 2

  const previzImageIndex = firstPropImageIndex + propLabels.length

  const systemPrompt = buildBurstShootingSystemPrompt({
    burstIds: requestedBurstIds,
    characterLabels,
    hasPreviz: Boolean(resolvedPrevizDataUri),
    propLabels,
    sceneBrief,
    skillInstructions: instructions,
  })

  const generateBurstVideos = createGenerateBurstVideosTool({
    burstIds: requestedBurstIds,
    characterSheetDataUris: resolvedSheetDataUris,
    emit,
    previzImageDataUri: resolvedPrevizDataUri,
    propSheetDataUris: resolvedPropDataUris,
    resolution: options.resolution,
    sceneStillDataUri: resolvedSceneStillDataUri,
    threadId: options.threadId,
    videoModel: options.videoModel,
  })

  emit?.({
    message: `Staging ${burstCount} camera grammar ${burstNoun} (${requestedBurstDefs.map((def) => def.title).join(", ")})…`,
    type: "status",
  })

  const requestedBurstLabel = requestedBurstDefs
    .map((def) => `${def.burstId} (${def.title})`)
    .join(", ")

  const userContent = [
    ...toImageParts([
      resolvedSceneStillDataUri,
      ...resolvedSheetDataUris,
      ...resolvedPropDataUris,
      ...(resolvedPrevizDataUri ? [resolvedPrevizDataUri] : []),
    ]),
    {
      text: [
        `Load the "${SkillName.BurstShootingDirector}" skill first, inspect @Image 1 (Scene Visual Still), ${[
          ...resolvedSheetDataUris.map(
            (_, i) => `@Image ${i + 2} (${characterLabels[i]})`
          ),
          ...propLabels.map(
            (label, i) => `@Image ${firstPropImageIndex + i} (Prop: ${label})`
          ),
          ...(resolvedPrevizDataUri
            ? [`@Image ${previzImageIndex} (Previz Blocking Frame)`]
            : []),
        ].join(
          ", "
        )}, and then call generateBurstVideos with ONLY these ${burstCount} 5-second Seedance 2.5 Draft ${burstNoun} in order: ${requestedBurstLabel}.`,
        "Blocking is off. Never use C1-C12 codes, and do not return a scene note or run order.",
        "If @Image 1 contains one or more people, replace the matching person(s) completely and naturally with the attached character sheet(s) (@Image 2+) and refer to them by their exact bound labels throughout every prompt.",
        sceneBrief?.trim()
          ? `Scene Brief: ${sceneBrief.trim()}\nIf the Scene Brief specifies any wardrobe change or other visual alteration to a subject on @Image 2+, honor it across every requested burst by narrowing that character's @Image Asset Map binding to facial identity and unaltered traits, excluding the overridden sheet trait, and locking the altered look in Maintain Consistency.`
          : "No written brief provided — derive the dramatic beat directly from the visual still and character sheets.",
      ].join("\n"),
      type: "text" as const,
    },
  ]
  return runToolAgent<BurstVideosBatchOutput>({
    abortSignal,
    agentLabel: "Burst Shooting Director",
    agentProvider: options.agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.GenerateBurstVideos,
    tools: { ...skillTools, generateBurstVideos },
  })
}

/**
 * Runs the Epic Director agent (`ToolLoopAgent`), loading
 * `.skills/shotcaller-v2/SKILL.md` via `bash-tool` + `just-bash` and
 * rendering two Seedance 2.5 Draft (480p) videos (a continuous shot and a multi-shot cut) from the
 * character sheets, selected stills, and the user's brief.
 *
 * @param options - Character sheets, selected stills, duration, optional brief, and optional `emit`.
 * @returns The two generated draft videos.
 */
export async function runEpicDirectorAgent(
  options: RunEpicDirectorAgentOptions
): Promise<DirectorVideosBatchOutput> {
  const {
    abortSignal,
    brief,
    cameraReport,
    characterSheets,
    durationSeconds,
    emit,
    frames,
    promptsOnly,
  } = options
  const shotList = briefDisablesStoryboard(brief) ? undefined : options.shotList

  emit?.({
    message: "Epic Director is reading character sheets & selected stills…",
    type: "status",
  })

  const [references, { instructions, tools: skillTools }] = await Promise.all([
    resolveDirectorReferences({ characterSheets, frames }),
    loadAgentSkillToolkit(),
  ])
  const { frameDataUris, sheetDataUris } = references

  const characterLabels = characterSheets.map((sheet) =>
    resolveCharacterLabel(sheet.variantNumber, sheet.label)
  )

  const systemPrompt = buildEpicDirectorSystemPrompt({
    brief,
    cameraReport,
    characterLabels,
    durationSeconds,
    frames,
    shotList,
    skillInstructions: instructions,
    videoModel: options.videoModel,
    voicedLabels: references.voices.map((voice) => voice.label),
  })

  const modelOption = resolveVideoModelOption(options.videoModel)
  const generateDirectorVideos = createGenerateDirectorVideosTool({
    durationSeconds,
    emit,
    promptsOnly,
    references,
    threadId: options.threadId,
    videoModel: options.videoModel,
  })

  emit?.({
    message: `Directing 2 ${durationSeconds}s ${modelOption.longLabel} ${modelOption.supportsDraftUpscale ? "drafts" : "videos"} (continuous + multi-shot)…`,
    type: "status",
  })

  const firstFrameImageIndex = sheetDataUris.length + 1
  const userContent = [
    ...toImageParts([...sheetDataUris, ...frameDataUris]),
    {
      text: [
        `Load the "${resolveDirectorSkillName(options.videoModel)}" skill first, inspect ${[
          ...sheetDataUris.map(
            (_, i) => `@Image ${i + 1} (${characterLabels[i]})`
          ),
          ...frames.map(
            (frame, i) =>
              `@Image ${firstFrameImageIndex + i} (Burst ${frame.burstId} still)`
          ),
        ].join(
          ", "
        )}, and then call generateDirectorVideos once with exactly 2 ${durationSeconds}-second videos: the continuous shot first, then the multi-shot cut.`,
        brief?.trim()
          ? `Director Brief: ${brief.trim()}`
          : "No written brief provided — derive the scene beat directly from the stills and character sheets.",
      ].join("\n"),
      type: "text" as const,
    },
  ]
  return runToolAgent<DirectorVideosBatchOutput>({
    abortSignal,
    agentLabel: "Epic Director",
    agentProvider: options.agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.GenerateDirectorVideos,
    tools: { ...skillTools, generateDirectorVideos },
  })
}

/**
 * Runs the Shot List Planner agent (`ToolLoopAgent` vision), loading
 * `.skills/shot-list-planner/SKILL.md` and drafting 3 to 5 shots from the
 * character sheets and the selected stills. The planner never takes a brief:
 * a written Director brief turns the storyboard off.
 *
 * @param options - Sheets, stills, duration, and an optional abort signal.
 * @returns The drafted shots, which the user then edits.
 */
export async function runShotListPlannerAgent(
  options: RunShotListPlannerAgentOptions
): Promise<ShotListDraft> {
  const { abortSignal, characterSheets, durationSeconds, frames, slots } =
    options
  if (slots && slots.length !== frames.length) {
    throw new Error("Slot mode needs exactly one slot per frame.")
  }

  const [
    { frameDataUris, sheetDataUris },
    { instructions, tools: skillTools },
  ] = await Promise.all([
    resolveDirectorReferences({ characterSheets, frames }),
    loadAgentSkillToolkit(),
  ])

  const characterLabels = characterSheets.map((sheet) =>
    resolveCharacterLabel(sheet.variantNumber, sheet.label)
  )

  const systemPrompt = buildShotListPlannerSystemPrompt({
    characterLabels,
    durationSeconds,
    frames,
    skillInstructions: instructions,
    slots,
  })

  const submitShotList = createSubmitShotListTool({
    durationSeconds,
    slotDurations: slots?.map((slot) => slot.durationSeconds),
  })

  const firstFrameImageIndex = sheetDataUris.length + 1
  const userContent = [
    ...toImageParts([...sheetDataUris, ...frameDataUris]),
    {
      text: [
        `Load the "${SkillName.ShotListPlanner}" skill first, inspect ${[
          ...sheetDataUris.map(
            (_, i) => `@Image ${i + 1} (${characterLabels[i]})`
          ),
          ...frames.map(
            (frame, i) =>
              `@Image ${firstFrameImageIndex + i} (Burst ${frame.burstId} still)`
          ),
        ].join(", ")}, and then call submitShotList once with ${
          slots
            ? `${slots.length} shot${slots.length === 1 ? "" : "s"}, one per still in order`
            : `3 to 5 shots totalling ${durationSeconds} seconds`
        }.`,
        "Derive the scene beat directly from the stills and character sheets.",
      ].join("\n"),
      type: "text" as const,
    },
  ]
  return runToolAgent<ShotListDraft>({
    abortSignal,
    agentLabel: "Shot List Planner",
    agentProvider: options.agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.SubmitShotList,
    tools: { ...skillTools, submitShotList },
  })
}

/**
 * Runs the Scene Camera Analyst agent (`ToolLoopAgent` vision), loading
 * `.skills/scene-camera-analyst/SKILL.md` and reading the capture details of
 * the uploaded scene still.
 *
 * @param options - Scene still data URI or URL, and an optional abort signal.
 * @returns The technical Camera Report, including the paste-ready look line.
 */
export async function runSceneCameraAnalystAgent(
  options: RunSceneCameraAnalystAgentOptions
): Promise<SceneCameraReport> {
  const { abortSignal, sceneStillDataUri } = options

  const [resolvedSceneStillDataUri, { instructions, tools: skillTools }] =
    await Promise.all([
      resolveMediaToDataUri(sceneStillDataUri),
      loadAgentSkillToolkit(),
    ])

  const systemPrompt = buildSceneCameraAnalystSystemPrompt({
    skillInstructions: instructions,
  })

  const submitCameraReport = createSubmitCameraReportTool()

  const userContent = [
    ...toImageParts([resolvedSceneStillDataUri]),
    {
      text: `Load the "${SkillName.SceneCameraAnalyst}" skill first, analyze Image 1 (the uploaded scene still), and call submitCameraReport once with the full technical Camera Report.`,
      type: "text" as const,
    },
  ]
  return runToolAgent<SceneCameraReport>({
    abortSignal,
    agentLabel: "Scene Camera Analyst",
    agentProvider: options.agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.SubmitCameraReport,
    tools: { ...skillTools, submitCameraReport },
  })
}

/**
 * Runs the Previz Layout Artist agent (`ToolLoopAgent`), loading
 * `.skills/previz-layout-artist/SKILL.md` and laying out a floor, set pieces,
 * placements, and a shot camera from the scene still and the cast and props.
 *
 * @param options - Scene still, optional brief, and the subjects to place.
 * @returns The sanitized layout: every subject placed exactly once.
 */
export async function runPrevizLayoutAgent(
  options: RunPrevizLayoutAgentOptions
): Promise<PrevizLayout> {
  const { abortSignal, sceneBrief, sceneStillDataUri, subjects } = options

  const [
    resolvedSceneStillDataUri,
    subjectDataUris,
    { instructions, tools: skillTools },
  ] = await Promise.all([
    resolveMediaToDataUri(sceneStillDataUri),
    Promise.all(
      subjects.map((subject) => resolveMediaToDataUri(subject.imageUrl))
    ),
    loadAgentSkillToolkit(),
  ])

  const systemPrompt = buildPrevizLayoutSystemPrompt({
    skillInstructions: instructions,
  })

  const submitPrevizLayout = createSubmitPrevizLayoutTool()

  const subjectLines = subjects.map(
    (subject, index) =>
      `- Image ${index + 2}: assetId "${subject.assetId}" (${subject.assetId.startsWith("prop-") ? "prop" : "character"}: ${subject.label})`
  )

  const userContent = [
    ...toImageParts([resolvedSceneStillDataUri, ...subjectDataUris]),
    {
      text: [
        `Load the "${SkillName.PrevizLayoutArtist}" skill first, study Image 1 (the scene still), and count every person the brief and still call for, then call submitPrevizLayout once with a placement for every asset below (copying each assetId exactly), an extra for every other person, and set pieces for everything the brief implies (seats, doors, tables), not only what the still shows.`,
        subjectLines.join("\n"),
        sceneBrief?.trim()
          ? `Scene Brief: ${sceneBrief.trim()}`
          : "No written brief provided: derive the staging directly from the scene still.",
      ].join("\n"),
      type: "text" as const,
    },
  ]
  const raw = await runToolAgent<SubmitPrevizLayoutInput>({
    abortSignal,
    agentLabel: "Previz Layout Artist",
    agentProvider: options.agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.SubmitPrevizLayout,
    tools: { ...skillTools, submitPrevizLayout },
  })

  return sanitizePrevizLayout(
    raw,
    subjects.map((subject) => subject.assetId)
  )
}

/** Options for running the Frame Selects Editor agent. */
export interface RunFrameSelectsAgentOptions {
  /** Optional abort signal to cancel extraction and the agent. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Burst specification the clip was generated from. */
  burst: BurstVideoInputItem
  /** Character sheets used to judge whether frames are on-model. */
  characterSheets: readonly BurstCharacterSheetRef[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Local `/generated/...` path or remote URL of the burst MP4. */
  videoUrl: string
}

/**
 * Runs the Frame Selects Editor agent (`ToolLoopAgent` vision),
 * loading `.skills/frame-selects-editor/SKILL.md`, reviewing one candidate frame
 * per detected cut in a burst clip, and persisting every distinct select.
 *
 * @param options - Burst spec, video URL, character sheets, and optional threadId.
 * @returns The chronological selects with persisted image URLs.
 */
export async function runFrameSelectsAgent(
  options: RunFrameSelectsAgentOptions
): Promise<BurstFrameSelect[]> {
  const { abortSignal, burst, characterSheets, threadId, videoUrl } = options

  const [candidates, sheetDataUris, { instructions, tools: skillTools }] =
    await Promise.all([
      extractCandidateFrames({ abortSignal, videoUrl }),
      Promise.all(
        characterSheets.map((sheet) =>
          resolveMediaToDataUri(sheet.sheetImageUrl)
        )
      ),
      loadAgentSkillToolkit(),
    ])

  if (candidates.length === 0) {
    throw new Error(`No frames could be extracted from Burst ${burst.burstId}.`)
  }

  const systemPrompt = buildFrameSelectsSystemPrompt({
    candidateCount: candidates.length,
    characterLabels: characterSheets.map((sheet) =>
      resolveCharacterLabel(sheet.variantNumber, sheet.label)
    ),
    skillInstructions: instructions,
  })

  const selectBurstFrames = createSelectBurstFramesTool({
    burstId: burst.burstId,
    candidates,
    threadId,
  })

  const userContent = [
    ...toImageParts(sheetDataUris),
    ...candidates.flatMap((candidate) => [
      {
        text: `Frame ${padTwoDigits(candidate.frameIndex + 1)} @ ${candidate.timestampSeconds.toFixed(2)}s`,
        type: "text" as const,
      },
      ...toImageParts([
        `data:image/jpeg;base64,${Buffer.from(candidate.bytes).toString("base64")}`,
      ]),
    ]),
    {
      text: [
        `Load the "${SkillName.FrameSelectsEditor}" skill first, review all ${candidates.length} candidate frames from Burst ${burst.burstId} — ${burst.title} (${burst.grammar}), and call selectBurstFrames with every distinct, sharp, on-model frame (no upper limit; skip only duplicates and flawed frames).`,
        `Burst prompt for context:\n${burst.prompt}`,
      ].join("\n"),
      type: "text" as const,
    },
  ]

  return runToolAgent<BurstFrameSelect[]>({
    abortSignal,
    agentLabel: "Frame Selects Editor",
    agentProvider: options.agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.SelectBurstFrames,
    tools: { ...skillTools, selectBurstFrames },
  })
}

/**
 * Runs the Face Variation Casting Director agent (`ToolLoopAgent`),
 * loading `.skills/face-variation-casting-director/SKILL.md` via `bash-tool` + `just-bash`
 * and generating 10 character variants on the selected fal.ai image model
 * (Nano Banana 3 by default).
 *
 * @param options - Uploaded selfie data URI, optional steering notes, and optional `emit`.
 * @returns Reference read, identity anchor, coherence note, and 10 generated variants.
 */
export async function runFaceVariationCastingAgent(
  options: RunFaceVariationCastingAgentOptions
): Promise<FaceVariantsBatchOutput> {
  const {
    abortSignal,
    emit,
    selfieDataUri,
    steeringNotes,
    vividness = DEFAULT_CASTING_VIVIDNESS,
    wardrobeImages = [],
    wardrobeNotes,
  } = options

  emit?.({
    message:
      wardrobeImages.length > 0
        ? "Casting Director is reading facial anatomy & wardrobe references…"
        : "Casting Director is reading facial anatomy & lighting…",
    type: "status",
  })

  const [
    resolvedSelfieDataUri,
    resolvedWardrobeDataUris,
    { instructions, tools: skillTools },
  ] = await Promise.all([
    resolveMediaToDataUri(selfieDataUri),
    Promise.all(wardrobeImages.map((image) => resolveMediaToDataUri(image))),
    loadAgentSkillToolkit(),
  ])

  const systemPrompt = buildFaceVariationSystemPrompt({
    skillInstructions: instructions,
    steeringNotes,
    vividness,
    wardrobeImageCount: resolvedWardrobeDataUris.length,
    wardrobeNotes,
  })

  const generateFaceVariants = createGenerateFaceVariantsTool({
    emit,
    imageModel: options.imageModel,
    selfieDataUri: resolvedSelfieDataUri,
    threadId: options.threadId,
    wardrobeDataUris: resolvedWardrobeDataUris,
  })

  emit?.({
    message: "Writing the Identity Anchor and 10 character looks…",
    type: "status",
  })

  const wardrobeReferenceLine =
    resolvedWardrobeDataUris.length === 1
      ? "Image 2 is the wardrobe reference photo — dress all 10 variants in this exact outfit (ignoring any person/face/background in Image 2)."
      : resolvedWardrobeDataUris.length > 1
        ? `Image 2 through Image ${resolvedWardrobeDataUris.length + 1} are wardrobe reference photos — dress all 10 variants in these exact garments (ignoring any person/face/background in the clothing photos).`
        : ""

  const userContent = [
    ...toImageParts([resolvedSelfieDataUri, ...resolvedWardrobeDataUris]),
    {
      text: [
        `Load the "${SkillName.FaceVariationCastingDirector}" skill first, analyze Image 1 (the uploaded selfie)${resolvedWardrobeDataUris.length > 0 ? " and the attached wardrobe reference image(s)" : ""}, construct the verbatim Identity Anchor and shared Cinematic Studio soft cinematic lighting lock, and call generateFaceVariants with 10 distinct character variants.`,
        `Vividness Level: ${vividness.toUpperCase()} — ${describeCastingVividness(vividness)}.`,
        wardrobeReferenceLine,
        wardrobeNotes?.trim() ? `Wardrobe Note: ${wardrobeNotes.trim()}` : "",
        steeringNotes?.trim()
          ? `Creative Steering Note: ${steeringNotes.trim()}`
          : `No specific steering note provided — explore ten distinct looks at ${vividness.toUpperCase()} vividness photographed cleanly in the dark charcoal Cinematic Studio under one shared soft cinematic lighting lock.`,
      ]
        .filter(Boolean)
        .join("\n"),
      type: "text" as const,
    },
  ]
  return runToolAgent<FaceVariantsBatchOutput>({
    abortSignal,
    agentLabel: "Face Variation Casting Director",
    agentProvider: options.agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.GenerateFaceVariants,
    tools: { ...skillTools, generateFaceVariants },
  })
}
