import { sanitizePrevizLayout } from "@/lib/previz/layout"
import { padTwoDigits, runWithConcurrency } from "@/lib/utils"

import {
  loadAgentSkills,
  runToolAgent,
  toImageParts,
} from "./agent-runner"
import {
  normalizeSceneInputs,
  resolveBurstReferenceImages,
} from "./burst-references"
import {
  type AgentProviderId,
  BURST_DEFINITIONS,
  type BurstVideoResolution,
  type CastingVividness,
  CHARACTER_VOICE_MAX_SECONDS,
  DEFAULT_CASTING_VIVIDNESS,
  type DirectorTechniqueId,
  FRAME_CANDIDATE_COUNT,
  FRAME_CANDIDATE_MAX,
  FRAME_SELECTS_BATCH_SIZE,
  getBurstDurationSeconds,
  type ImageModelId,
  isSceneDigestBurst,
  normalizeBurstIds,
  resolveCharacterLabel,
  resolveVideoModelOption,
  SCENE_DIGEST_FRAME_CANDIDATE_MAX,
  SCENE_DIGEST_FRAME_FALLBACK_COUNT,
  SkillName,
  ToolName,
  VIDEO_SHEET_DURATION_SECONDS,
  type VideoModelId,
} from "./constants"
import { resolveDirectorReferences } from "./director-references"
import type {
  BurstStreamEvent,
  CastingStreamEvent,
  DirectorStreamEvent,
  EmitEvent,
  VideoSheetStreamEvent,
  VoiceDesignStreamEvent,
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
  buildSceneDigestPlannerSystemPrompt,
  buildSceneMoodBoardAnalystSystemPrompt,
  buildShotListPlannerSystemPrompt,
  buildVideoSheetSystemPrompt,
  buildVoiceDesignSystemPrompt,
  describeCastingVividness,
  resolveDirectorSkillName,
} from "./prompts"
import {
  buildSceneDigestBurstSpec,
  type SceneDigestShot,
  selectSceneDigestReferences,
} from "./scene-digest"
import {
  createGenerateBurstVideosTool,
  createGenerateDirectorVideosTool,
  createGenerateFaceVariantsTool,
  createGenerateVideoSheetTool,
  createGenerateVoiceOptionsTool,
  createSelectBurstFramesTool,
  createSubmitCameraReportTool,
  createSubmitMoodBoardReportTool,
  createSubmitPrevizLayoutTool,
  createSubmitSceneDigestShotsTool,
  createSubmitShotListTool,
  generateBurstClip,
  normalizeSelfieInputs,
  type PreparedSceneDigestBurst,
} from "./tools"
import type { SubmitPrevizLayoutInput } from "./schemas"
import { readVoiceDataUri } from "./voice-audio"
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
  PropSheetRef,
  SceneCameraReport,
  SceneMoodBoardReport,
  ShotListDraft,
  ShotListItem,
  VideoSheetResultItem,
  VoiceDesignBatchOutput,
} from "./types"

/** Options for running the Burst Shooting Director agent. */
export interface RunBurstShootingDirectorAgentOptions {
  /** Optional abort signal to cancel the agent and its video jobs. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Ordered burst method IDs requested for this run (`A`–`G`). Defaults to Framing (`E`). */
  burstIds?: readonly BurstId[]
  /** Optional Camera Report look line used for Burst G VISUAL STYLE & FINISH when no mood board style blend is set. */
  cameraLookLine?: string
  /** Selected characters' generated 16:9 Three-Panel Body Composite sheets. */
  characterSheets: readonly {
    label: string
    sheetImageUrl: string
    variantNumber: number
  }[]
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<BurstStreamEvent>
  /** Previz blocking frame, referenced after the prop sheets (Bursts A–F). */
  previzImage?: string
  /** Optional included prop sheets, referenced after the character sheets. */
  propSheets?: readonly BurstPropSheetRef[]
  /** Output resolution for generated burst clips (`480p`, `720p`, `1080p`, or `4k`). */
  resolution?: BurstVideoResolution
  /** Optional scene description, dramatic action brief, or full verbatim screenplay scene for Burst G. */
  sceneBrief?: string
  /** Optional user look note (up to 600 chars) injected as DIRECTOR NOTES in Burst G Scene Digest. */
  sceneDirectorNotes?: string
  /** Optional data URI or public URL of the primary uploaded 16:9 Scene Visual Still (`@Image 1`). Required for A–F; optional for G only. */
  sceneStillDataUri?: string
  /** Optional ordered data URIs or URLs of all scene images (`@Image 1..M`; length > 1 = mood board mode). */
  sceneStillDataUris?: readonly string[]
  /** Optional blended visual style description synthesized from a multi-image mood board. */
  sceneStyleBlend?: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model for rendering burst clips. Defaults to Seedance 2.6. */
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
  /** Optional explicit prompting technique override (`scene-director-seedance` or `scene-director-muse`). */
  directorTechnique?: DirectorTechniqueId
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
  /** Video model for rendering Director clips. Defaults to Seedance 2.6. */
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

/** Options for running the Scene Mood Board Analyst agent. */
export interface RunSceneMoodBoardAnalystAgentOptions {
  /** Optional abort signal to cancel the agent. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Ordered data URIs or public URLs of the uploaded mood board images (`Image 1..M`, at least 2). */
  sceneStillDataUris: readonly string[]
}

/** Options for running the Previz Layout Artist agent. */
export interface RunPrevizLayoutAgentOptions {
  /** Optional abort signal to cancel the agent. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Optional scene description or dramatic action brief. */
  sceneBrief?: string
  /** Data URI or public URL of the primary uploaded Scene Visual Still (`Image 1`). */
  sceneStillDataUri: string
  /** Optional ordered data URIs or URLs of all scene mood board references (`Image 1..M`). */
  sceneStillDataUris?: readonly string[]
  /** Optional blended visual style description synthesized from a multi-image mood board. */
  sceneStyleBlend?: string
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
  /** Optional attached character prop references (logos on clothing, jewelry, signature objects). */
  propSheets?: readonly PropSheetRef[]
  /** Data URI or public URL of the primary uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional ordered data URIs or URLs of all uploaded reference photos of the same person (`Image 1..R`). */
  selfieDataUris?: readonly string[]
  /** Optional 1-line creative direction or world/era steering note. */
  steeringNotes?: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Vividness / avant-gardeness tier controlling facial features, styling, and wardrobe. */
  vividness?: CastingVividness
  /** Optional clothing/wardrobe reference image URLs or data URIs (`Image 2..K`). */
  wardrobeImages?: readonly string[]
  /** Optional text note describing the wardrobe all variants should wear. */
  wardrobeNotes?: string
}

/**
 * Runs the Burst Shooting Director agent (`ToolLoopAgent`),
 * loading `.skills/burst-shooting-director/SKILL.md` inline into the system prompt
 * and generating the requested 5-second Seedance 2.6 burst videos (`A`–`F`).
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
    cameraLookLine,
    characterSheets,
    emit,
    previzImage,
    propSheets = [],
    sceneBrief,
    sceneDirectorNotes,
    sceneStillDataUri,
    sceneStillDataUris,
    sceneStyleBlend,
  } = options

  const requestedBurstIds = normalizeBurstIds(burstIds)
  const freezeBurstIds = requestedBurstIds.filter(
    (id) => !isSceneDigestBurst(id)
  )
  const hasSceneDigest = requestedBurstIds.some((id) => isSceneDigestBurst(id))
  const hasFreezeBursts = freezeBurstIds.length > 0
  const freezeBurstDefs = freezeBurstIds.map(
    (id) => BURST_DEFINITIONS.find((def) => def.burstId === id)!
  )
  const freezeBurstCount = freezeBurstDefs.length
  const freezeBurstNoun = freezeBurstCount === 1 ? "burst" : "bursts"

  const normalizedSceneCount = normalizeSceneInputs(
    sceneStillDataUri,
    sceneStillDataUris
  ).length
  const isMoodBoard = normalizedSceneCount > 1

  emit?.({
    message: !hasFreezeBursts
      ? "Choreographing 60 timecoded 0.5s hard-cut shots for 30s Scene Digest…"
      : isMoodBoard
        ? propSheets.length > 0
          ? `Burst Shooting Director is blending ${normalizedSceneCount} mood board refs with character sheets & props…`
          : `Burst Shooting Director is blending ${normalizedSceneCount} mood board refs with character sheets…`
        : propSheets.length > 0
          ? "Burst Shooting Director is reading scene still, character sheets & props…"
          : "Burst Shooting Director is reading scene still & character sheets…",
    type: "status",
  })

  const [
    {
      previzDataUri: resolvedPrevizDataUri,
      propDataUris: resolvedPropDataUris,
      sceneStillDataUri: resolvedSceneStillDataUri,
      sceneStillDataUris: resolvedSceneStillDataUris,
      sheetDataUris: resolvedSheetDataUris,
    },
    instructions,
  ] = await Promise.all([
    resolveBurstReferenceImages({
      characterSheets,
      previzImage,
      propSheets,
      sceneStillDataUri,
      sceneStillDataUris,
    }),
    hasFreezeBursts
      ? loadAgentSkills(SkillName.BurstShootingDirector)
      : Promise.resolve(""),
  ])

  const characterLabels = characterSheets.map((sheet) =>
    resolveCharacterLabel(sheet.variantNumber, sheet.label)
  )
  const propLabels = propSheets.map((prop) => prop.label)

  const planPreparedSceneDigest = async (): Promise<PreparedSceneDigestBurst> => {
    const digestRefs = selectSceneDigestReferences({
      characterSheets: characterLabels.map((label, index) => ({
        dataUri: resolvedSheetDataUris[index]!,
        label,
      })),
      propSheets: propLabels.map((label, index) => ({
        dataUri: resolvedPropDataUris[index]!,
        label,
      })),
      sceneImages: resolvedSceneStillDataUris.map((dataUri) => ({
        dataUri,
      })),
    })

    const plannerSystemPrompt = buildSceneDigestPlannerSystemPrompt({
      cameraLookLine,
      directorNotes: sceneDirectorNotes,
      referenceBindings: digestRefs.bindings,
      sceneBrief,
      visualStyle: sceneStyleBlend,
    })

    const submitSceneDigestShots = createSubmitSceneDigestShotsTool()
    const referenceList =
      digestRefs.bindings.length > 0
        ? digestRefs.bindings
            .map((binding) => `@Image${binding.imageIndex} (${binding.label})`)
            .join(", ")
        : "the scene brief"

    const plannerUserContent = [
      ...toImageParts(digestRefs.orderedReferenceImages),
      {
        text: [
          `Inspect ${referenceList} and call submitSceneDigestShots once with EXACTLY 60 ordered 0.5-second hard-cut shots covering the full 30-second storyline chronologically.`,
          "Enforce extreme adjacent-cut visual whiplash on every cut (never place similar shot sizes, focal lengths, elevations, or camera setups back-to-back) and keep every shot locked off with zero motion blur.",
          "Refer to characters with short visual handles plus their exact @ImageN tag (never paste raw filenames or hashes).",
        ].join("\n"),
        type: "text" as const,
      },
    ]

    const plannedShots = await runToolAgent<SceneDigestShot[]>({
      abortSignal,
      agentLabel: "Scene Digest Choreographer",
      agentProvider: options.agentProvider,
      instructions: plannerSystemPrompt,
      messages: [{ content: plannerUserContent, role: "user" }],
      toolName: ToolName.SubmitSceneDigestShots,
      tools: { submitSceneDigestShots },
    })

    const burst = buildSceneDigestBurstSpec({
      cameraLookLine,
      directorNotes: sceneDirectorNotes,
      referenceBindings: digestRefs.bindings,
      sceneText: sceneBrief,
      shots: plannedShots,
      visualStyle: sceneStyleBlend,
    })

    return {
      burst,
      characterImageIndices: digestRefs.characterImageIndices,
      orderedReferenceImages: digestRefs.orderedReferenceImages,
      startImageIndex: digestRefs.startImageIndex,
    }
  }

  // Burst G (30s Scene Digest) plans 60 explicit 0.5s timecoded HARD CUT shots
  // so Muse Video 2, Seedance 2.6, and HappyWan execute crisp cuts without
  // lingering holds. When only G is requested, skip the A–F agent completely.
  if (!hasFreezeBursts && hasSceneDigest) {
    const preparedSceneDigest = await planPreparedSceneDigest()
    emit?.({
      bursts: [preparedSceneDigest.burst],
      type: "burst.plan",
    })

    const result = await generateBurstClip({
      abortSignal,
      burst: preparedSceneDigest.burst,
      characterImageIndices: preparedSceneDigest.characterImageIndices,
      orderedReferenceImages: preparedSceneDigest.orderedReferenceImages,
      resolution: options.resolution,
      sceneImageCount: resolvedSceneStillDataUris.length,
      startImageIndex: preparedSceneDigest.startImageIndex,
      threadId: options.threadId,
      videoModel: options.videoModel,
    })
    emit?.({ burst: result, type: "burst.video" })
    return { bursts: [result] }
  }

  // When both A–F and G are selected, plan Burst G's 60 shots in parallel with
  // the A–F Burst Shooting Director agent so total planning latency stays flat.
  const preparedSceneDigestPromise = hasSceneDigest
    ? planPreparedSceneDigest()
    : undefined
  preparedSceneDigestPromise?.catch(() => undefined)

  const sceneImageCount = resolvedSceneStillDataUris.length
  const firstCharacterImageIndex = sceneImageCount + 1
  const firstPropImageIndex =
    firstCharacterImageIndex + resolvedSheetDataUris.length
  const previzImageIndex = firstPropImageIndex + propLabels.length

  const systemPrompt = buildBurstShootingSystemPrompt({
    burstIds: freezeBurstIds,
    characterLabels,
    hasPreviz: Boolean(resolvedPrevizDataUri),
    propLabels,
    sceneBrief,
    sceneImageCount,
    sceneStyleBlend,
    skillInstructions: instructions,
  })

  const generateBurstVideos = createGenerateBurstVideosTool({
    burstIds: freezeBurstIds,
    characterSheetDataUris: resolvedSheetDataUris,
    emit,
    previzImageDataUri: resolvedPrevizDataUri,
    propSheetDataUris: resolvedPropDataUris,
    resolution: options.resolution,
    sceneDigestBurst: preparedSceneDigestPromise,
    sceneStillDataUri: resolvedSceneStillDataUri,
    sceneStillDataUris: resolvedSceneStillDataUris,
    threadId: options.threadId,
    videoModel: options.videoModel,
  })

  emit?.({
    message: `Staging ${freezeBurstCount} camera grammar ${freezeBurstNoun} (${freezeBurstDefs.map((def) => def.title).join(", ")})${hasSceneDigest ? " + 30s Scene Digest" : ""}…`,
    type: "status",
  })

  const requestedBurstLabel = freezeBurstDefs
    .map((def) => `${def.burstId} (${def.title}, ${def.durationSeconds}s)`)
    .join(", ")

  const sceneImageDescriptors =
    sceneImageCount > 1
      ? resolvedSceneStillDataUris.map(
          (_, i) => `@Image ${i + 1} (Mood Board Ref ${i + 1})`
        )
      : ["@Image 1 (Scene Visual Still)"]

  const characterRangeCue =
    resolvedSheetDataUris.length > 1
      ? `@Image ${firstCharacterImageIndex}..@Image ${firstCharacterImageIndex + resolvedSheetDataUris.length - 1}`
      : `@Image ${firstCharacterImageIndex}`

  const userContent = [
    ...toImageParts([
      ...resolvedSceneStillDataUris,
      ...resolvedSheetDataUris,
      ...resolvedPropDataUris,
      ...(resolvedPrevizDataUri ? [resolvedPrevizDataUri] : []),
    ]),
    {
      text: [
        `Following the "${SkillName.BurstShootingDirector}" instructions in your system prompt, inspect ${[
          ...sceneImageDescriptors,
          ...resolvedSheetDataUris.map(
            (_, i) => `@Image ${firstCharacterImageIndex + i} (${characterLabels[i]})`
          ),
          ...propLabels.map(
            (label, i) => `@Image ${firstPropImageIndex + i} (Prop: ${label})`
          ),
          ...(resolvedPrevizDataUri
            ? [`@Image ${previzImageIndex} (Previz Blocking Frame)`]
            : []),
        ].join(
          ", "
        )}, and then call generateBurstVideos with ONLY these ${freezeBurstCount} ${freezeBurstNoun} in order: ${requestedBurstLabel}.`,
        "Blocking is off. Never use C1-C12 codes, and do not return a scene note or run order.",
        sceneImageCount > 1
          ? `Treat @Image 1..@Image ${sceneImageCount} as a visual mood board and synthesize ONE cohesive blended-style world (never a collage or split-screen). Insert the cast from ${characterRangeCue} natively into that blended visual world using their exact bound labels throughout every prompt, ignoring any unrelated people in the mood board images unless the Scene Brief explicitly borrows their staging.`
          : "If @Image 1 contains one or more people, replace the matching person(s) completely and naturally with the attached character sheet(s) (@Image 2+) and refer to them by their exact bound labels throughout every prompt.",
        ...(sceneImageCount > 1 && sceneStyleBlend?.trim()
          ? [`Mood Board Style Blend: ${sceneStyleBlend.trim()}`]
          : []),
        sceneBrief?.trim()
          ? `Scene Brief: ${sceneBrief.trim()}\nIf the Scene Brief specifies any wardrobe change or other visual alteration to a subject on ${characterRangeCue}, honor it across every requested burst by narrowing that character's @Image Asset Map binding to facial identity and unaltered traits, excluding the overridden sheet trait, and locking the altered look in Maintain Consistency.`
          : `No written brief provided — derive the dramatic beat directly from the ${sceneImageCount > 1 ? "blended mood board world" : "visual still"} and character sheets.`,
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
    tools: { generateBurstVideos },
  })
}

/**
 * Runs the Epic Director agent (`ToolLoopAgent`), loading
 * `.skills/scene-director-seedance/SKILL.md` (or `.skills/scene-director-muse/SKILL.md`) inline and
 * rendering two directed videos (a continuous shot and a multi-shot cut) from the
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
    directorTechnique,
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

  const modelOption = resolveVideoModelOption(options.videoModel)
  const directorSkillName = resolveDirectorSkillName(
    options.videoModel,
    directorTechnique
  )
  const [references, instructions] = await Promise.all([
    resolveDirectorReferences({
      abortSignal,
      characterSheets,
      frames,
      maxCombinedVideoSeconds: modelOption.falSchema.maxCombinedVideoSeconds,
      skipVideoUpload:
        Boolean(promptsOnly) || !modelOption.supportsVideoReferences,
    }),
    shotList && shotList.length > 0
      ? loadAgentSkills(directorSkillName, SkillName.ShotListFormat)
      : loadAgentSkills(directorSkillName),
  ])
  const { frameDataUris, sheetDataUris } = references

  const characterLabels = characterSheets.map((sheet) =>
    resolveCharacterLabel(sheet.variantNumber, sheet.label)
  )

  const systemPrompt = buildEpicDirectorSystemPrompt({
    brief,
    cameraReport,
    characterLabels,
    directorTechnique: directorSkillName,
    durationSeconds,
    frames,
    shotList,
    skillInstructions: instructions,
    videoModel: options.videoModel,
    videoSheetRefs: modelOption.supportsVideoReferences
      ? (references.videoSheets ?? []).map((sheet) => ({
          label: sheet.label,
          signatureNotes: sheet.signatureNotes,
        }))
      : [],
    voicedAccentOverrides: references.voices.flatMap((voice) =>
      voice.voiceAccent
        ? [{ label: voice.label, voiceAccent: voice.voiceAccent }]
        : []
    ),
    voicedLabels: references.voices.map((voice) => voice.label),
  })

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
        `Following the "${directorSkillName}" instructions in your system prompt, inspect ${[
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
    tools: { generateDirectorVideos },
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
    instructions,
  ] = await Promise.all([
    resolveDirectorReferences({
      characterSheets,
      frames,
      skipVideoUpload: true,
    }),
    loadAgentSkills(SkillName.ShotListPlanner, SkillName.ShotListFormat),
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
        `Following the "${SkillName.ShotListPlanner}" instructions in your system prompt, inspect ${[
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
    tools: { submitShotList },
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

  const [resolvedSceneStillDataUri, instructions] =
    await Promise.all([
      resolveMediaToDataUri(sceneStillDataUri),
      loadAgentSkills(SkillName.SceneCameraAnalyst),
    ])

  const systemPrompt = buildSceneCameraAnalystSystemPrompt({
    skillInstructions: instructions,
  })

  const submitCameraReport = createSubmitCameraReportTool()

  const userContent = [
    ...toImageParts([resolvedSceneStillDataUri]),
    {
      text: `Following the "${SkillName.SceneCameraAnalyst}" instructions in your system prompt, analyze Image 1 (the uploaded scene still), and call submitCameraReport once with the full technical Camera Report.`,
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
    tools: { submitCameraReport },
  })
}

/**
 * Runs the Scene Mood Board Analyst agent (`ToolLoopAgent` vision), loading
 * `.skills/scene-mood-board-analyst/SKILL.md` and blending the visual styles
 * across 2–6 uploaded mood board images.
 *
 * @param options - Ordered mood board image data URIs/URLs and an optional abort signal.
 * @returns The Blended Visual Style & Camera Report (`styleBlend`, `imageContributions`, `lookLine`, etc.).
 */
export async function runSceneMoodBoardAnalystAgent(
  options: RunSceneMoodBoardAnalystAgentOptions
): Promise<SceneMoodBoardReport> {
  const { abortSignal, sceneStillDataUris } = options

  const [resolvedSceneDataUris, instructions] = await Promise.all([
    Promise.all(
      sceneStillDataUris.map((image) => resolveMediaToDataUri(image))
    ),
    loadAgentSkills(SkillName.SceneMoodBoardAnalyst),
  ])

  const imageCount = resolvedSceneDataUris.length
  const systemPrompt = buildSceneMoodBoardAnalystSystemPrompt({
    imageCount,
    skillInstructions: instructions,
  })

  const submitMoodBoardReport = createSubmitMoodBoardReportTool()

  const userContent = [
    ...toImageParts(resolvedSceneDataUris),
    {
      text: `Following the "${SkillName.SceneMoodBoardAnalyst}" instructions in your system prompt, analyze Image 1 through Image ${imageCount} together as a visual mood board, blend their visual styles into ONE cohesive shootable aesthetic where cast characters can be inserted naturally, and call submitMoodBoardReport once with all ${imageCount} imageContributions, the paste-ready styleBlend, the 4-part colorPalette, and the matching technical lookLine.`,
      type: "text" as const,
    },
  ]

  return runToolAgent<SceneMoodBoardReport>({
    abortSignal,
    agentLabel: "Scene Mood Board Analyst",
    agentProvider: options.agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.SubmitMoodBoardReport,
    tools: { submitMoodBoardReport },
  })
}

/**
 * Runs the Previz Layout Artist agent (`ToolLoopAgent`), loading
 * `.skills/previz-layout-artist/SKILL.md` and laying out a floor, set pieces,
 * placements, and a shot camera from the scene still (or mood board) and the cast and props.
 *
 * @param options - Scene image(s), optional style blend & brief, and the subjects to place.
 * @returns The sanitized layout: every subject placed exactly once.
 */
export async function runPrevizLayoutAgent(
  options: RunPrevizLayoutAgentOptions
): Promise<PrevizLayout> {
  const {
    abortSignal,
    sceneBrief,
    sceneStillDataUri,
    sceneStillDataUris,
    sceneStyleBlend,
    subjects,
  } = options

  const normalizedSceneRefs = normalizeSceneInputs(
    sceneStillDataUri,
    sceneStillDataUris
  )

  const [resolvedSceneDataUris, subjectDataUris, instructions] =
    await Promise.all([
      Promise.all(
        normalizedSceneRefs.map((ref) => resolveMediaToDataUri(ref))
      ),
      Promise.all(
        subjects.map((subject) => resolveMediaToDataUri(subject.imageUrl))
      ),
      loadAgentSkills(SkillName.PrevizLayoutArtist),
    ])

  const sceneImageCount = resolvedSceneDataUris.length
  const isMoodBoard = sceneImageCount > 1

  const systemPrompt = buildPrevizLayoutSystemPrompt({
    sceneImageCount,
    skillInstructions: instructions,
  })

  const submitPrevizLayout = createSubmitPrevizLayoutTool()

  const subjectLines = subjects.map(
    (subject, index) =>
      `- Image ${sceneImageCount + index + 1}: assetId "${subject.assetId}" (${subject.assetId.startsWith("prop-") ? "prop" : "character"}: ${subject.label})`
  )

  const userContent = [
    ...toImageParts([...resolvedSceneDataUris, ...subjectDataUris]),
    {
      text: [
        isMoodBoard
          ? `Following the "${SkillName.PrevizLayoutArtist}" instructions in your system prompt, study Image 1 through Image ${sceneImageCount} as a visual mood board and synthesize ONE coherent playable 3D stage (room/exterior architecture, set pieces, and sampled palette) matching their blended style and the Scene Brief. Ignore unrelated people in the mood board images, count every person the brief calls for, then call submitPrevizLayout once with a placement for every asset below (copying each assetId exactly), an extra for every other person, and set pieces for everything the brief and blended world imply.`
          : `Following the "${SkillName.PrevizLayoutArtist}" instructions in your system prompt, study Image 1 (the scene still), and count every person the brief and still call for, then call submitPrevizLayout once with a placement for every asset below (copying each assetId exactly), an extra for every other person, and set pieces for everything the brief implies (seats, doors, tables), not only what the still shows.`,
        ...(isMoodBoard && sceneStyleBlend?.trim()
          ? [`Mood Board Style Blend: ${sceneStyleBlend.trim()}`]
          : []),
        subjectLines.join("\n"),
        sceneBrief?.trim()
          ? `Scene Brief: ${sceneBrief.trim()}`
          : isMoodBoard
            ? "No written brief provided: derive a cohesive stage and blocking layout directly from the blended mood board references."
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
    tools: { submitPrevizLayout },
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
  const isSceneDigest = isSceneDigestBurst(burst.burstId)
  const durationSeconds = getBurstDurationSeconds(burst.burstId)

  const [candidates, sheetDataUris, instructions] =
    await Promise.all([
      extractCandidateFrames({
        abortSignal,
        durationSeconds,
        fallbackCount: isSceneDigest
          ? SCENE_DIGEST_FRAME_FALLBACK_COUNT
          : FRAME_CANDIDATE_COUNT,
        maxCandidates: isSceneDigest
          ? SCENE_DIGEST_FRAME_CANDIDATE_MAX
          : FRAME_CANDIDATE_MAX,
        videoUrl,
      }),
      Promise.all(
        characterSheets.map((sheet) =>
          resolveMediaToDataUri(sheet.sheetImageUrl)
        )
      ),
      loadAgentSkills(SkillName.FrameSelectsEditor),
    ])

  if (candidates.length === 0) {
    throw new Error(`No frames could be extracted from Burst ${burst.burstId}.`)
  }

  const characterLabels = characterSheets.map((sheet) =>
    resolveCharacterLabel(sheet.variantNumber, sheet.label)
  )

  const batches: (typeof candidates)[] = []
  if (candidates.length <= FRAME_SELECTS_BATCH_SIZE) {
    batches.push(candidates)
  } else {
    for (
      let offset = 0;
      offset < candidates.length;
      offset += FRAME_SELECTS_BATCH_SIZE
    ) {
      batches.push(candidates.slice(offset, offset + FRAME_SELECTS_BATCH_SIZE))
    }
  }

  const batchResults = await runWithConcurrency(
    batches,
    2,
    async (batch, batchIndex) => {
      const startFrameNumber = batch[0]!.frameIndex + 1
      const endFrameNumber = batch[batch.length - 1]!.frameIndex + 1
      const batchNote =
        batches.length > 1
          ? ` (segment ${batchIndex + 1} of ${batches.length}, Frame ${padTwoDigits(startFrameNumber)}–Frame ${padTwoDigits(endFrameNumber)})`
          : ""

      const systemPrompt = buildFrameSelectsSystemPrompt({
        candidateCount: batch.length,
        characterLabels,
        endFrameNumber,
        skillInstructions: instructions,
        startFrameNumber,
      })

      const selectBurstFrames = createSelectBurstFramesTool({
        burstId: burst.burstId,
        candidates,
        maxFrameNumber: endFrameNumber,
        minFrameNumber: startFrameNumber,
        threadId,
      })

      const userContent = [
        ...toImageParts(sheetDataUris),
        ...batch.flatMap((candidate) => [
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
            `Following the "${SkillName.FrameSelectsEditor}" instructions in your system prompt, review all ${batch.length} candidate frames${batchNote} from Burst ${burst.burstId} — ${burst.title} (${burst.grammar}), and call selectBurstFrames with every distinct, sharp, on-model frame using their exact global Frame NN numbers (no upper limit; skip only duplicates and flawed frames).`,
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
        tools: { selectBurstFrames },
      })
    }
  )

  return batchResults.flat()
}

/**
 * Runs the Face Variation Casting Director agent (`ToolLoopAgent`),
 * loading `.skills/face-variation-casting-director/SKILL.md` inline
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
    propSheets = [],
    selfieDataUri,
    selfieDataUris,
    steeringNotes,
    vividness = DEFAULT_CASTING_VIVIDNESS,
    wardrobeImages = [],
    wardrobeNotes,
  } = options

  const inputSelfies = normalizeSelfieInputs(selfieDataUri, selfieDataUris)
  const readTargets = [
    inputSelfies.length > 1
      ? `facial anatomy across ${inputSelfies.length} angles`
      : "facial anatomy",
    wardrobeImages.length > 0 ? "wardrobe" : null,
    propSheets.length > 0 ? "character props" : null,
  ].filter((part): part is string => Boolean(part))
  emit?.({
    message:
      readTargets.length > 1
        ? `Casting Director is reading ${readTargets.slice(0, -1).join(", ")} & ${readTargets[readTargets.length - 1]}…`
        : inputSelfies.length > 1
          ? `Casting Director is reading facial anatomy across ${inputSelfies.length} angles…`
          : "Casting Director is reading facial anatomy & lighting…",
    type: "status",
  })

  const [
    resolvedSelfieDataUris,
    resolvedWardrobeDataUris,
    resolvedPropSheets,
    instructions,
  ] = await Promise.all([
    Promise.all(inputSelfies.map((image) => resolveMediaToDataUri(image))),
    Promise.all(wardrobeImages.map((image) => resolveMediaToDataUri(image))),
    Promise.all(
      propSheets.map(async (prop) => ({
        dataUri: await resolveMediaToDataUri(prop.imageUrl),
        label: prop.label.trim() || "Prop",
      }))
    ),
    loadAgentSkills(SkillName.FaceVariationCastingDirector),
  ])

  const referenceImageCount = resolvedSelfieDataUris.length
  const propLabels = resolvedPropSheets.map((prop) => prop.label)
  const firstWardrobeImageIndex = referenceImageCount + 1
  const firstPropImageIndex =
    firstWardrobeImageIndex + resolvedWardrobeDataUris.length

  const systemPrompt = buildFaceVariationSystemPrompt({
    propLabels,
    referenceImageCount,
    skillInstructions: instructions,
    steeringNotes,
    vividness,
    wardrobeImageCount: resolvedWardrobeDataUris.length,
    wardrobeNotes,
  })

  const generateFaceVariants = createGenerateFaceVariantsTool({
    emit,
    imageModel: options.imageModel,
    propSheets: resolvedPropSheets,
    selfieDataUri: resolvedSelfieDataUris[0]!,
    selfieDataUris: resolvedSelfieDataUris,
    threadId: options.threadId,
    wardrobeDataUris: resolvedWardrobeDataUris,
  })

  emit?.({
    message: "Writing the Identity Anchor and 10 character looks…",
    type: "status",
  })

  const subjectReferencePhrase =
    referenceImageCount === 1
      ? "Image 1 (the uploaded selfie)"
      : `Image 1 through Image ${referenceImageCount} (${referenceImageCount} reference photos of the same person)`

  const wardrobeReferenceLine =
    resolvedWardrobeDataUris.length === 1
      ? `Image ${firstWardrobeImageIndex} is the wardrobe reference photo — dress all 10 variants in this exact outfit (ignoring any person/face/background in Image ${firstWardrobeImageIndex}).`
      : resolvedWardrobeDataUris.length > 1
        ? `Image ${firstWardrobeImageIndex} through Image ${firstWardrobeImageIndex + resolvedWardrobeDataUris.length - 1} are wardrobe reference photos — dress all 10 variants in these exact garments (ignoring any person/face/background in the clothing photos).`
        : ""

  const propReferenceLine =
    resolvedPropSheets.length > 0
      ? `${resolvedPropSheets
          .map(
            (prop, index) =>
              `Image ${firstPropImageIndex + index} ("${prop.label}")`
          )
          .join(
            ", "
          )} ${resolvedPropSheets.length === 1 ? "is a required character prop reference" : "are required character prop references"} — faithfully incorporate ${resolvedPropSheets.length === 1 ? "it" : "all of them"} as part of the character across all 10 variants (applying any logo/graphic cleanly onto clothing, wearing any jewelry/necklace/accessory naturally, and carrying/holding/recording any favourite object so both the portrait and Step 04 turnaround sheet preserve it).`
      : ""

  const attachedRefSummary = [
    resolvedWardrobeDataUris.length > 0
      ? "the attached wardrobe reference image(s)"
      : null,
    resolvedPropSheets.length > 0
      ? "the attached character prop reference image(s)"
      : null,
  ]
    .filter((part): part is string => Boolean(part))
    .join(" and ")

  const userContent = [
    ...toImageParts([
      ...resolvedSelfieDataUris,
      ...resolvedWardrobeDataUris,
      ...resolvedPropSheets.map((prop) => prop.dataUri),
    ]),
    {
      text: [
        `Following the "${SkillName.FaceVariationCastingDirector}" instructions in your system prompt, analyze ${subjectReferencePhrase}${attachedRefSummary ? ` and ${attachedRefSummary}` : ""}, construct the verbatim Identity Anchor and shared Cinematic Studio soft cinematic lighting lock, and call generateFaceVariants with 10 distinct character variants.`,
        `Vividness Level: ${vividness.toUpperCase()} — ${describeCastingVividness(vividness)}.`,
        wardrobeReferenceLine,
        wardrobeNotes?.trim() ? `Wardrobe Note: ${wardrobeNotes.trim()}` : "",
        propReferenceLine,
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
    tools: { generateFaceVariants },
  })
}

/** Options for running the Voice Designer agent. */
export interface RunVoiceDesignAgentOptions {
  /** Optional abort signal to cancel the agent and Seed Audio 1.5 synthesis jobs. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Optional user voice direction or signature-move notes. */
  directionNote?: string
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<VoiceDesignStreamEvent>
  /** Character display name. */
  label: string
  /** Local `/generated/...` URL or data URI of the 16:9 character image sheet. */
  sheetImageUrl: string
  /** 1-based cast slot (`1`–`21`). */
  slot: number
  /** Optional world/era steering notes from Step 01. */
  steeringNotes?: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Optional casting physical transformation notes. */
  transformation?: string
  /** Optional requested voice accent (e.g. "British (RP)", "Scottish", "French"). */
  voiceAccent?: string
  /** Optional casting wardrobe notes. */
  wardrobe?: string
}

/**
 * Runs the Voice Designer agent (`ToolLoopAgent` vision), loading
 * `.skills/voice-design/SKILL.md`, designing 3 contrasting character voices by
 * describing the person behind each voice, and synthesizing all 3 in parallel
 * through Seed Audio 1.5.
 */
export async function runVoiceDesignAgent(
  options: RunVoiceDesignAgentOptions
): Promise<VoiceDesignBatchOutput> {
  const {
    abortSignal,
    agentProvider,
    directionNote,
    emit,
    label,
    sheetImageUrl,
    slot,
    steeringNotes,
    threadId,
    transformation,
    voiceAccent,
    wardrobe,
  } = options

  emit?.({
    message: `Voice Designer is studying ${label}'s character sheet…`,
    type: "status",
  })

  const [sheetDataUri, instructions] = await Promise.all([
    resolveMediaToDataUri(sheetImageUrl),
    loadAgentSkills(SkillName.VoiceDesign),
  ])

  const systemPrompt = buildVoiceDesignSystemPrompt({
    directionNote,
    label,
    skillInstructions: instructions,
    steeringNotes,
    transformation,
    voiceAccent,
    wardrobe,
  })

  const generateVoiceOptions = createGenerateVoiceOptionsTool({
    emit,
    slot,
    threadId,
  })

  emit?.({
    message: `Inventing 3 contrasting voices for ${label}…`,
    type: "status",
  })

  const userContent = [
    ...toImageParts([sheetDataUri]),
    {
      text: [
        `Following the "${SkillName.VoiceDesign}" instructions in your system prompt, inspect Image 1 (${label}'s 16:9 character sheet), and call generateVoiceOptions once with 3 genuinely contrasting voices (A, B, C) described through the person behind each voice (never pitch or speed numbers).`,
        voiceAccent?.trim()
          ? `Requested voice accent (REQUIRED for all 3 options A, B, and C): ${voiceAccent.trim()}`
          : null,
        directionNote?.trim()
          ? `User voice & signature-move notes: ${directionNote.trim()}`
          : "No explicit voice note provided — derive three plausible, contrasting human voices directly from the face, posture, and wardrobe on Image 1.",
      ]
        .filter((line): line is string => Boolean(line))
        .join("\n"),
      type: "text" as const,
    },
  ]

  return runToolAgent<VoiceDesignBatchOutput>({
    abortSignal,
    agentLabel: "Voice Designer",
    agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.GenerateVoiceOptions,
    tools: { generateVoiceOptions },
  })
}

/** Options for running the Character Video Sheet Director agent. */
export interface RunVideoSheetDirectorAgentOptions {
  /** Optional abort signal to cancel directing and rendering. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Clip duration in seconds (default 10). */
  durationSeconds?: number
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<VideoSheetStreamEvent>
  /** Character display name. */
  label: string
  /** Output resolution (`480p`, `720p`, `1080p`, or `4k`). */
  resolution?: BurstVideoResolution
  /** Local `/generated/...` URL or data URI of the character's 16:9 image sheet (`@Image1`). */
  sheetImageUrl: string
  /** Optional user signature moves & demeanor notes. */
  signatureNotes?: string
  /** 1-based cast slot (`1`–`21`). */
  slot: number
  /** Optional world/era steering note from Step 01. */
  steeringNotes?: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Optional casting physical transformation notes. */
  transformation?: string
  /** Video model for rendering the video sheet. Defaults to Seedance 2.6. */
  videoModel?: VideoModelId
  /** Optional user-requested voice accent override for the talking close-up. */
  voiceAccent?: string
  /** Public `/generated/...` MP3 URL of the character's bound voice. */
  voiceAudioUrl: string
  /** Optional person-behind-the-voice description when invented via Voice Design. */
  voicePersonaDescription?: string
  /** Optional persona title when invented via Voice Design. */
  voicePersonaTitle?: string
  /** Optional audition line spoken in the voice sample. */
  voiceSampleLine?: string
  /** Optional casting wardrobe notes. */
  wardrobe?: string
}

/**
 * Runs the Character Video Sheet Director agent (`ToolLoopAgent` vision),
 * loading `.skills/video-sheet-director/SKILL.md` and rendering one 10-second
 * 16:9 split-screen Character Video Sheet (left half: locked talking head
 * close-up; right half: simultaneous silent full-body 360-degree turnaround &
 * signature move) with the character's voice built in.
 */
export async function runVideoSheetDirectorAgent(
  options: RunVideoSheetDirectorAgentOptions
): Promise<VideoSheetResultItem> {
  const {
    abortSignal,
    agentProvider,
    durationSeconds = VIDEO_SHEET_DURATION_SECONDS,
    emit,
    label,
    resolution,
    sheetImageUrl,
    signatureNotes,
    slot,
    steeringNotes,
    threadId,
    transformation,
    videoModel,
    voiceAccent,
    voiceAudioUrl,
    voicePersonaDescription,
    voicePersonaTitle,
    voiceSampleLine,
    wardrobe,
  } = options

  emit?.({
    message: `Preparing ${label}'s image sheet & bound voice…`,
    type: "status",
  })

  const [sheetDataUri, voiceDataUri, instructions] =
    await Promise.all([
      resolveMediaToDataUri(sheetImageUrl),
      readVoiceDataUri(voiceAudioUrl, CHARACTER_VOICE_MAX_SECONDS),
      loadAgentSkills(SkillName.VideoSheetDirector),
    ])

  const systemPrompt = buildVideoSheetSystemPrompt({
    durationSeconds,
    label,
    signatureNotes,
    skillInstructions: instructions,
    steeringNotes,
    transformation,
    voiceAccent,
    voicePersonaDescription,
    voicePersonaTitle,
    voiceSampleLine,
    wardrobe,
  })

  const generateVideoSheet = createGenerateVideoSheetTool({
    durationSeconds,
    emit,
    label,
    resolution,
    sheetDataUri,
    slot,
    threadId,
    videoModel,
    voiceAccent,
    voiceDataUri,
  })

  emit?.({
    message: `Directing ${durationSeconds}s video sheet for ${label}…`,
    type: "status",
  })

  const userContent = [
    ...toImageParts([sheetDataUri]),
    {
      text: [
        `Following the "${SkillName.VideoSheetDirector}" instructions in your system prompt, inspect @Image1 (${label}'s 16:9 character sheet), and call generateVideoSheet once with a complete ${durationSeconds}-second side-by-side split-screen Character Video Sheet prompt: continuous 0–${durationSeconds}s split layout with ${label}'s locked talking head close-up on the left (expressive face and attached voice) and ${label}'s locked silent full-body 360-degree turnaround (no speaking, mouth closed/relaxed) showcasing their signature move on the right at the same time.`,
        voiceAccent?.trim()
          ? `Voice accent override (REQUIRED): ${label} speaks with a natural ${voiceAccent.trim()} accent.`
          : null,
        signatureNotes?.trim()
          ? `Signature moves & performance notes: ${signatureNotes.trim()}`
          : "No explicit signature move given — invent a grounded, character-true expression shift and physical signature move matching the wardrobe and demeanor on @Image1.",
      ]
        .filter((line): line is string => Boolean(line))
        .join("\n"),
      type: "text" as const,
    },
  ]

  return runToolAgent<VideoSheetResultItem>({
    abortSignal,
    agentLabel: "Video Sheet Director",
    agentProvider,
    instructions: systemPrompt,
    messages: [{ content: userContent, role: "user" }],
    toolName: ToolName.GenerateVideoSheet,
    tools: { generateVideoSheet },
  })
}
