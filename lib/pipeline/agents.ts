import { openai } from "@ai-sdk/openai"
import { stepCountIs, ToolLoopAgent } from "ai"

import { padTwoDigits } from "@/lib/utils"
import { createSkillBashToolkit } from "@/lib/skill-bash"
import { getSkillTool } from "@/lib/skill-cache"

import { generateWithForcedToolRetry, toImageParts } from "./agent-runner"
import { resolveBurstReferenceImages } from "./burst-references"
import {
  AGENT_MAX_STEPS,
  AGENT_MODEL_ID,
  FORCED_TOOL_RETRY_STEP_COUNT,
  type ImageModelId,
  resolveCharacterLabel,
  SkillName,
  ToolName,
} from "./constants"
import { resolveDirectorReferenceImages } from "./director-references"
import type {
  BurstStreamEvent,
  CastingStreamEvent,
  DirectorStreamEvent,
  EmitEvent,
} from "./events"
import { extractCandidateFrames } from "./frame-extraction"
import { resolveMediaToDataUri } from "./media-storage"
import {
  buildBurstShootingSystemPrompt,
  buildEpicDirectorSystemPrompt,
  buildFaceVariationSystemPrompt,
  buildFrameSelectsSystemPrompt,
  buildSceneCameraAnalystSystemPrompt,
  buildShotListPlannerSystemPrompt,
} from "./prompts"
import {
  createGenerateBurstVideosTool,
  createGenerateDirectorVideosTool,
  createGenerateFaceVariantsTool,
  createSelectBurstFramesTool,
  createSubmitCameraReportTool,
  createSubmitShotListTool,
} from "./tools"
import type {
  BurstCharacterSheetRef,
  BurstFrameSelect,
  BurstPropSheetRef,
  BurstVideoInputItem,
  BurstVideosBatchOutput,
  DirectorCameraReport,
  DirectorFrameRef,
  DirectorVideosBatchOutput,
  FaceVariantsBatchOutput,
  SceneCameraReport,
  ShotListDraft,
  ShotListItem,
} from "./types"

/** Options for running the Burst Shooting Director agent. */
export interface RunBurstShootingDirectorAgentOptions {
  /** Optional abort signal to cancel the agent and its video jobs. */
  abortSignal?: AbortSignal
  /** Selected characters' generated 16:9 Three-Panel Body Composite sheets. */
  characterSheets: readonly {
    label: string
    sheetImageUrl: string
    variantNumber: number
  }[]
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<BurstStreamEvent>
  /** Optional included prop sheets, referenced after the character sheets. */
  propSheets?: readonly BurstPropSheetRef[]
  /** Optional scene description or dramatic action brief. */
  sceneBrief?: string
  /** Data URI or public URL of the uploaded 16:9 Scene Visual Still (`@Image 1`). */
  sceneStillDataUri: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** Options for running the Epic Director agent. */
export interface RunEpicDirectorAgentOptions {
  /** Optional abort signal to cancel the agent and its video jobs. */
  abortSignal?: AbortSignal
  /** Optional creative brief from the user. */
  brief?: string
  /** Optional Camera Report read from the scene still, possibly edited by the user. */
  cameraReport?: DirectorCameraReport
  /** Selected characters' generated 16:9 Three-Panel Body Composite sheets. */
  characterSheets: readonly {
    label: string
    sheetImageUrl: string
    variantNumber: number
  }[]
  /** Setpiece duration in seconds applied to every variation. */
  durationSeconds: number
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<DirectorStreamEvent>
  /** Selected Step 07 stills, referenced after the character sheets. */
  frames: readonly DirectorFrameRef[]
  /** Save the JSON + TXT prompts without rendering videos. */
  promptsOnly?: boolean
  /** Optional Step 08 shot list. It drives the multi-shot cut only. */
  shotList?: readonly ShotListItem[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** Options for running the Shot List Planner agent. */
export interface RunShotListPlannerAgentOptions {
  /** Optional abort signal to cancel the agent. */
  abortSignal?: AbortSignal
  /** Optional creative brief from the user. */
  brief?: string
  /** Selected characters' generated 16:9 Three-Panel Body Composite sheets. */
  characterSheets: readonly BurstCharacterSheetRef[]
  /** Target total duration of the shots in seconds. */
  durationSeconds: number
  /** Selected Step 07 stills, referenced after the character sheets. */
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
  /** Data URI or public URL of the uploaded Scene Visual Still (`Image 1`). */
  sceneStillDataUri: string
}

/** Options for running the Face Variation Casting Director agent. */
export interface RunFaceVariationCastingAgentOptions {
  /** Optional abort signal to cancel the agent and its image jobs. */
  abortSignal?: AbortSignal
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<CastingStreamEvent>
  /** Image model for the 10 portraits. Defaults to Seedream 5.0 Pro. */
  imageModel?: ImageModelId
  /** Data URI or public URL of the uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional 1-line creative direction or world/era steering note. */
  steeringNotes?: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/**
 * Runs the Burst Shooting Director agent (`ToolLoopAgent`),
 * loading `.skills/burst-shooting-director/SKILL.md` via `bash-tool` + `just-bash`
 * and generating three 5-second Seedance 2.5 Draft burst videos (`Burst A`–`Burst C`).
 *
 * @param options - Scene visual still, character sheets, optional scene brief, and optional `emit`.
 * @returns The three generated 5-second burst videos, scene lock, and run order.
 */
export async function runBurstShootingDirectorAgent(
  options: RunBurstShootingDirectorAgentOptions
): Promise<BurstVideosBatchOutput> {
  const {
    abortSignal,
    characterSheets,
    emit,
    propSheets = [],
    sceneBrief,
    sceneStillDataUri,
  } = options

  emit?.({
    message:
      propSheets.length > 0
        ? "Burst Shooting Director is reading scene still, character sheets & props…"
        : "Burst Shooting Director is reading scene still & character sheets…",
    type: "status",
  })

  const [
    {
      propDataUris: resolvedPropDataUris,
      sceneStillDataUri: resolvedSceneStillDataUri,
      sheetDataUris: resolvedSheetDataUris,
    },
    { files, instructions, skill },
  ] = await Promise.all([
    resolveBurstReferenceImages({
      characterSheets,
      propSheets,
      sceneStillDataUri,
    }),
    getSkillTool(),
  ])
  const { tools: bashTools } = await createSkillBashToolkit({
    extraInstructions: instructions,
    files,
  })

  const characterLabels = characterSheets.map((sheet) =>
    resolveCharacterLabel(sheet.variantNumber, sheet.label)
  )

  const propLabels = propSheets.map((prop) => prop.label)
  const firstPropImageIndex = resolvedSheetDataUris.length + 2

  const systemPrompt = buildBurstShootingSystemPrompt({
    characterLabels,
    propLabels,
    sceneBrief,
    skillInstructions: instructions,
  })

  const generateBurstVideos = createGenerateBurstVideosTool({
    characterSheetDataUris: resolvedSheetDataUris,
    emit,
    propSheetDataUris: resolvedPropDataUris,
    sceneStillDataUri: resolvedSceneStillDataUri,
    threadId: options.threadId,
  })

  emit?.({
    message:
      "Staging 6 camera grammar bursts (Framing, Lens, Orbit, Occlusion, Rig, Angle)…",
    type: "status",
  })

  const userContent = [
    ...toImageParts([
      resolvedSceneStillDataUri,
      ...resolvedSheetDataUris,
      ...resolvedPropDataUris,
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
        ].join(
          ", "
        )}, and then call generateBurstVideos with all 3 5-second Seedance 2.5 Draft bursts (A through C).`,
        "Blocking is off. Never use C1-C12 codes, and do not return a scene note or run order.",
        sceneBrief?.trim()
          ? `Scene Brief: ${sceneBrief.trim()}`
          : "No written brief provided — derive the dramatic beat directly from the visual still and character sheets.",
      ].join("\n"),
      type: "text" as const,
    },
  ]
  const messages = [{ content: userContent, role: "user" as const }]

  return generateWithForcedToolRetry<BurstVideosBatchOutput>({
    abortSignal,
    agent: new ToolLoopAgent({
      instructions: systemPrompt,
      model: openai(AGENT_MODEL_ID),
      stopWhen: stepCountIs(AGENT_MAX_STEPS),
      tools: { ...bashTools, generateBurstVideos, skill },
    }),
    agentLabel: "Burst Shooting Director",
    buildForcedAgent: () =>
      new ToolLoopAgent({
        instructions: systemPrompt,
        model: openai(AGENT_MODEL_ID),
        stopWhen: stepCountIs(FORCED_TOOL_RETRY_STEP_COUNT),
        toolChoice: { toolName: ToolName.GenerateBurstVideos, type: "tool" },
        tools: { generateBurstVideos },
      }),
    messages,
    toolName: ToolName.GenerateBurstVideos,
  })
}

/**
 * Runs the Epic Director agent (`ToolLoopAgent`), loading
 * `.skills/seedance-epic-director/SKILL.md` via `bash-tool` + `just-bash` and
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
    shotList,
  } = options

  emit?.({
    message: "Epic Director is reading character sheets & selected stills…",
    type: "status",
  })

  const [
    { frameDataUris, orderedReferenceImages, sheetDataUris },
    { files, instructions, skill },
  ] = await Promise.all([
    resolveDirectorReferenceImages({ characterSheets, frames }),
    getSkillTool(),
  ])
  const { tools: bashTools } = await createSkillBashToolkit({
    extraInstructions: instructions,
    files,
  })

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
  })

  const generateDirectorVideos = createGenerateDirectorVideosTool({
    durationSeconds,
    emit,
    orderedReferenceImages,
    promptsOnly,
    threadId: options.threadId,
  })

  emit?.({
    message: `Directing 2 ${durationSeconds}s Seedance 2.5 drafts (continuous + multi-shot)…`,
    type: "status",
  })

  const firstFrameImageIndex = sheetDataUris.length + 1
  const userContent = [
    ...toImageParts([...sheetDataUris, ...frameDataUris]),
    {
      text: [
        `Load the "${SkillName.SeedanceEpicDirector}" skill first, inspect ${[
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
  const messages = [{ content: userContent, role: "user" as const }]

  return generateWithForcedToolRetry<DirectorVideosBatchOutput>({
    abortSignal,
    agent: new ToolLoopAgent({
      instructions: systemPrompt,
      model: openai(AGENT_MODEL_ID),
      stopWhen: stepCountIs(AGENT_MAX_STEPS),
      tools: { ...bashTools, generateDirectorVideos, skill },
    }),
    agentLabel: "Epic Director",
    buildForcedAgent: () =>
      new ToolLoopAgent({
        instructions: systemPrompt,
        model: openai(AGENT_MODEL_ID),
        stopWhen: stepCountIs(FORCED_TOOL_RETRY_STEP_COUNT),
        toolChoice: { toolName: ToolName.GenerateDirectorVideos, type: "tool" },
        tools: { generateDirectorVideos },
      }),
    messages,
    toolName: ToolName.GenerateDirectorVideos,
  })
}

/**
 * Runs the Shot List Planner agent (`ToolLoopAgent` vision), loading
 * `.skills/shot-list-planner/SKILL.md` and drafting 3 to 5 shots from the
 * character sheets, the selected stills, and the optional brief.
 *
 * @param options - Sheets, stills, duration, optional brief, and an optional abort signal.
 * @returns The drafted shots, which the user then edits.
 */
export async function runShotListPlannerAgent(
  options: RunShotListPlannerAgentOptions
): Promise<ShotListDraft> {
  const {
    abortSignal,
    brief,
    characterSheets,
    durationSeconds,
    frames,
    slots,
  } = options
  if (slots && slots.length !== frames.length) {
    throw new Error("Slot mode needs exactly one slot per frame.")
  }

  const [
    { frameDataUris, sheetDataUris },
    { files, instructions, skill },
  ] = await Promise.all([
    resolveDirectorReferenceImages({ characterSheets, frames }),
    getSkillTool(),
  ])
  const { tools: bashTools } = await createSkillBashToolkit({
    extraInstructions: instructions,
    files,
  })

  const characterLabels = characterSheets.map((sheet) =>
    resolveCharacterLabel(sheet.variantNumber, sheet.label)
  )

  const systemPrompt = buildShotListPlannerSystemPrompt({
    brief,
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
        ].join(
          ", "
        )}, and then call submitShotList once with ${
          slots
            ? `${slots.length} shot${slots.length === 1 ? "" : "s"}, one per still in order`
            : `3 to 5 shots totalling ${durationSeconds} seconds`
        }.`,
        brief?.trim()
          ? `Director Brief: ${brief.trim()}`
          : "No written brief provided — derive the scene beat directly from the stills and character sheets.",
      ].join("\n"),
      type: "text" as const,
    },
  ]
  const messages = [{ content: userContent, role: "user" as const }]

  return generateWithForcedToolRetry<ShotListDraft>({
    abortSignal,
    agent: new ToolLoopAgent({
      instructions: systemPrompt,
      model: openai(AGENT_MODEL_ID),
      stopWhen: stepCountIs(AGENT_MAX_STEPS),
      tools: { ...bashTools, skill, submitShotList },
    }),
    agentLabel: "Shot List Planner",
    buildForcedAgent: () =>
      new ToolLoopAgent({
        instructions: systemPrompt,
        model: openai(AGENT_MODEL_ID),
        stopWhen: stepCountIs(FORCED_TOOL_RETRY_STEP_COUNT),
        toolChoice: { toolName: ToolName.SubmitShotList, type: "tool" },
        tools: { submitShotList },
      }),
    messages,
    toolName: ToolName.SubmitShotList,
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

  const [resolvedSceneStillDataUri, { files, instructions, skill }] =
    await Promise.all([
      resolveMediaToDataUri(sceneStillDataUri),
      getSkillTool(),
    ])
  const { tools: bashTools } = await createSkillBashToolkit({
    extraInstructions: instructions,
    files,
  })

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
  const messages = [{ content: userContent, role: "user" as const }]

  return generateWithForcedToolRetry<SceneCameraReport>({
    abortSignal,
    agent: new ToolLoopAgent({
      instructions: systemPrompt,
      model: openai(AGENT_MODEL_ID),
      stopWhen: stepCountIs(AGENT_MAX_STEPS),
      tools: { ...bashTools, skill, submitCameraReport },
    }),
    agentLabel: "Scene Camera Analyst",
    buildForcedAgent: () =>
      new ToolLoopAgent({
        instructions: systemPrompt,
        model: openai(AGENT_MODEL_ID),
        stopWhen: stepCountIs(FORCED_TOOL_RETRY_STEP_COUNT),
        toolChoice: { toolName: ToolName.SubmitCameraReport, type: "tool" },
        tools: { submitCameraReport },
      }),
    messages,
    toolName: ToolName.SubmitCameraReport,
  })
}

/** Options for running the Frame Selects Editor agent. */
export interface RunFrameSelectsAgentOptions {
  /** Optional abort signal to cancel extraction and the agent. */
  abortSignal?: AbortSignal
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

  const [candidates, sheetDataUris, { files, instructions, skill }] =
    await Promise.all([
      extractCandidateFrames({ abortSignal, videoUrl }),
      Promise.all(
        characterSheets.map((sheet) =>
          resolveMediaToDataUri(sheet.sheetImageUrl)
        )
      ),
      getSkillTool(),
    ])

  if (candidates.length === 0) {
    throw new Error(`No frames could be extracted from Burst ${burst.burstId}.`)
  }

  const { tools: bashTools } = await createSkillBashToolkit({
    extraInstructions: instructions,
    files,
  })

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

  const messages = [{ content: userContent, role: "user" as const }]

  return generateWithForcedToolRetry<BurstFrameSelect[]>({
    abortSignal,
    agent: new ToolLoopAgent({
      instructions: systemPrompt,
      model: openai(AGENT_MODEL_ID),
      stopWhen: stepCountIs(AGENT_MAX_STEPS),
      tools: { ...bashTools, selectBurstFrames, skill },
    }),
    agentLabel: "Frame Selects Editor",
    buildForcedAgent: () =>
      new ToolLoopAgent({
        instructions: systemPrompt,
        model: openai(AGENT_MODEL_ID),
        stopWhen: stepCountIs(FORCED_TOOL_RETRY_STEP_COUNT),
        toolChoice: { toolName: ToolName.SelectBurstFrames, type: "tool" },
        tools: { selectBurstFrames },
      }),
    messages,
    toolName: ToolName.SelectBurstFrames,
  })
}

/**
 * Runs the Face Variation Casting Director agent (`ToolLoopAgent`),
 * loading `.skills/face-variation-casting-director/SKILL.md` via `bash-tool` + `just-bash`
 * and generating 10 character variants with Seedream 5.0 Pro (`bytedance/seedream/v5/pro/edit`).
 *
 * @param options - Uploaded selfie data URI, optional steering notes, and optional `emit`.
 * @returns Reference read, identity anchor, coherence note, and 10 generated variants.
 */
export async function runFaceVariationCastingAgent(
  options: RunFaceVariationCastingAgentOptions
): Promise<FaceVariantsBatchOutput> {
  const { abortSignal, emit, selfieDataUri, steeringNotes } = options

  emit?.({
    message: "Casting Director is reading facial anatomy & lighting…",
    type: "status",
  })

  const [resolvedSelfieDataUri, { files, instructions, skill }] =
    await Promise.all([resolveMediaToDataUri(selfieDataUri), getSkillTool()])
  const { tools: bashTools } = await createSkillBashToolkit({
    extraInstructions: instructions,
    files,
  })

  const systemPrompt = buildFaceVariationSystemPrompt({
    skillInstructions: instructions,
    steeringNotes,
  })

  const generateFaceVariants = createGenerateFaceVariantsTool({
    emit,
    imageModel: options.imageModel,
    selfieDataUri: resolvedSelfieDataUri,
    threadId: options.threadId,
  })

  emit?.({
    message: "Writing the Identity Anchor and 10 character looks…",
    type: "status",
  })

  const userContent = [
    ...toImageParts([resolvedSelfieDataUri]),
    {
      text: [
        `Load the "${SkillName.FaceVariationCastingDirector}" skill first, analyze Image 1 (the uploaded selfie), construct the verbatim Identity Anchor, and call generateFaceVariants with 10 distinct character variants.`,
        steeringNotes?.trim()
          ? `Creative Steering Note: ${steeringNotes.trim()}`
          : "No specific steering note provided — choose a cohesive, cinematic world and 35mm film look that flatters the subject.",
      ].join("\n"),
      type: "text" as const,
    },
  ]
  const messages = [{ content: userContent, role: "user" as const }]

  return generateWithForcedToolRetry<FaceVariantsBatchOutput>({
    abortSignal,
    agent: new ToolLoopAgent({
      instructions: systemPrompt,
      model: openai(AGENT_MODEL_ID),
      stopWhen: stepCountIs(AGENT_MAX_STEPS),
      tools: { ...bashTools, generateFaceVariants, skill },
    }),
    agentLabel: "Face Variation Casting Director",
    buildForcedAgent: () =>
      new ToolLoopAgent({
        instructions: systemPrompt,
        model: openai(AGENT_MODEL_ID),
        stopWhen: stepCountIs(FORCED_TOOL_RETRY_STEP_COUNT),
        toolChoice: { toolName: ToolName.GenerateFaceVariants, type: "tool" },
        tools: { generateFaceVariants },
      }),
    messages,
    toolName: ToolName.GenerateFaceVariants,
  })
}
