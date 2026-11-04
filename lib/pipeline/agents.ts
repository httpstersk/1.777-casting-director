import { openai } from "@ai-sdk/openai"
import { stepCountIs, ToolLoopAgent } from "ai"

import { createSkillBashToolkit } from "@/lib/skill-bash"
import { getSkillTool } from "@/lib/skill-cache"

import {
  AGENT_MAX_STEPS,
  AGENT_MODEL_ID,
  formatCharacterLabel,
  MAX_FRAME_SELECTS,
  SkillName,
} from "./constants"
import type { BurstStreamEvent, CastingStreamEvent, EmitEvent } from "./events"
import { extractCandidateFrames } from "./frame-extraction"
import { resolveMediaToDataUri } from "./media-storage"
import {
  buildBurstShootingSystemPrompt,
  buildFaceVariationSystemPrompt,
  buildFrameSelectsSystemPrompt,
} from "./prompts"
import {
  createGenerateBurstVideosTool,
  createGenerateFaceVariantsTool,
  createSelectBurstFramesTool,
} from "./tools"
import type {
  BurstCharacterSheetRef,
  BurstFrameSelect,
  BurstPropSheetRef,
  BurstVideoInputItem,
  BurstVideosBatchOutput,
  FaceVariantsBatchOutput,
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

/** Options for running the Face Variation Casting Director agent. */
export interface RunFaceVariationCastingAgentOptions {
  /** Optional abort signal to cancel the agent and its image jobs. */
  abortSignal?: AbortSignal
  /** Optional stream event emitter for progressive NDJSON updates. */
  emit?: EmitEvent<CastingStreamEvent>
  /** Data URI or public URL of the uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional 1-line creative direction or world/era steering note. */
  steeringNotes?: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/**
 * Extracts a typed tool output from completed `ToolLoopAgent` steps.
 */
function extractToolResultFromSteps<TOutput>(
  steps: ReadonlyArray<{
    toolResults?: ReadonlyArray<{
      output?: unknown
      toolName: string
    }>
  }>,
  targetToolName: string
): TOutput | null {
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const step = steps[i]
    if (!step.toolResults) continue
    for (const toolResult of step.toolResults) {
      if (toolResult.toolName === targetToolName && toolResult.output) {
        return toolResult.output as TOutput
      }
    }
  }
  return null
}

/**
 * Runs the Burst Shooting Director agent (`ToolLoopAgent` + `gpt-5.4-mini`),
 * loading `.skills/burst-shooting-director/SKILL.md` via `bash-tool` + `just-bash`
 * and generating six 5-second Seedance 2.5 Draft burst videos (`Burst A`–`Burst F`).
 *
 * @param options - Scene visual still, character sheets, optional scene brief, and optional `emit`.
 * @returns The six generated 5-second burst videos, scene lock, and run order.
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
    resolvedSceneStillDataUri,
    resolvedSheetDataUris,
    resolvedPropDataUris,
    { files, instructions, skill },
  ] = await Promise.all([
    resolveMediaToDataUri(sceneStillDataUri),
    Promise.all(
      characterSheets.map((sheet) => resolveMediaToDataUri(sheet.sheetImageUrl))
    ),
    Promise.all(propSheets.map((prop) => resolveMediaToDataUri(prop.imageUrl))),
    getSkillTool(),
  ])
  const { tools: bashTools } = await createSkillBashToolkit({
    extraInstructions: instructions,
    files,
  })

  const characterLabels = characterSheets.map((sheet) =>
    formatCharacterLabel(sheet.variantNumber)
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

  const agent = new ToolLoopAgent({
    instructions: systemPrompt,
    model: openai(AGENT_MODEL_ID),
    stopWhen: stepCountIs(AGENT_MAX_STEPS),
    tools: {
      ...bashTools,
      generateBurstVideos,
      skill,
    },
  })

  const userContent = [
    {
      image: resolvedSceneStillDataUri,
      type: "image" as const,
    },
    ...resolvedSheetDataUris.map((sheetUri) => ({
      image: sheetUri,
      type: "image" as const,
    })),
    ...resolvedPropDataUris.map((propUri) => ({
      image: propUri,
      type: "image" as const,
    })),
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
        )}, and then call generateBurstVideos with all 6 5-second Seedance 2.5 Draft bursts (A through F).`,
        "Blocking is off. Never use C1-C12 codes, and do not return a scene note or run order.",
        sceneBrief?.trim()
          ? `Scene Brief: ${sceneBrief.trim()}`
          : "No written brief provided — derive the dramatic beat directly from the visual still and character sheets.",
      ].join("\n"),
      type: "text" as const,
    },
  ]

  const initialResult = await agent.generate({
    abortSignal,
    messages: [
      {
        content: userContent,
        role: "user",
      },
    ],
  })

  const extracted = extractToolResultFromSteps<BurstVideosBatchOutput>(
    initialResult.steps,
    "generateBurstVideos"
  )
  if (extracted) {
    return extracted
  }

  // Corrective single-step retry forcing `generateBurstVideos` if the LLM stopped early.
  const forcedAgent = new ToolLoopAgent({
    instructions: systemPrompt,
    model: openai(AGENT_MODEL_ID),
    stopWhen: stepCountIs(2),
    toolChoice: {
      toolName: "generateBurstVideos",
      type: "tool",
    },
    tools: {
      generateBurstVideos,
    },
  })

  const retryResult = await forcedAgent.generate({
    abortSignal,
    messages: [
      {
        content: userContent,
        role: "user",
      },
    ],
  })

  const retryExtracted = extractToolResultFromSteps<BurstVideosBatchOutput>(
    retryResult.steps,
    "generateBurstVideos"
  )
  if (!retryExtracted) {
    throw new Error(
      "Burst Shooting Director agent completed without invoking generateBurstVideos."
    )
  }

  return retryExtracted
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
 * Runs the Frame Selects Editor agent (`ToolLoopAgent` + `gpt-5.4-mini` vision),
 * loading `.skills/frame-selects-editor/SKILL.md`, reviewing evenly spaced
 * candidate frames from one burst clip, and persisting up to 6 selects.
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
    characterLabels: characterSheets.map((sheet) => sheet.label),
    maxSelects: MAX_FRAME_SELECTS,
    skillInstructions: instructions,
  })

  const selectBurstFrames = createSelectBurstFramesTool({
    burstId: burst.burstId,
    candidates,
    threadId,
  })

  const userContent = [
    ...sheetDataUris.map((sheetUri) => ({
      image: sheetUri,
      type: "image" as const,
    })),
    ...candidates.flatMap((candidate) => [
      {
        text: `Frame ${String(candidate.frameIndex + 1).padStart(2, "0")} @ ${candidate.timestampSeconds.toFixed(2)}s`,
        type: "text" as const,
      },
      {
        image: `data:image/jpeg;base64,${Buffer.from(candidate.bytes).toString("base64")}`,
        type: "image" as const,
      },
    ]),
    {
      text: [
        `Load the "${SkillName.FrameSelectsEditor}" skill first, review all ${candidates.length} candidate frames from Burst ${burst.burstId} — ${burst.title} (${burst.grammar}), and call selectBurstFrames with up to ${MAX_FRAME_SELECTS} distinct, sharp, on-model selects.`,
        `Burst prompt for context:\n${burst.prompt}`,
      ].join("\n"),
      type: "text" as const,
    },
  ]

  const messages = [{ content: userContent, role: "user" as const }]

  const agent = new ToolLoopAgent({
    instructions: systemPrompt,
    model: openai(AGENT_MODEL_ID),
    stopWhen: stepCountIs(AGENT_MAX_STEPS),
    tools: {
      ...bashTools,
      selectBurstFrames,
      skill,
    },
  })

  const initialResult = await agent.generate({ abortSignal, messages })
  const extracted = extractToolResultFromSteps<BurstFrameSelect[]>(
    initialResult.steps,
    "selectBurstFrames"
  )
  if (extracted) {
    return extracted
  }

  // Corrective single-step retry forcing `selectBurstFrames` if the LLM stopped early.
  const forcedAgent = new ToolLoopAgent({
    instructions: systemPrompt,
    model: openai(AGENT_MODEL_ID),
    stopWhen: stepCountIs(2),
    toolChoice: {
      toolName: "selectBurstFrames",
      type: "tool",
    },
    tools: {
      selectBurstFrames,
    },
  })

  const retryResult = await forcedAgent.generate({ abortSignal, messages })
  const retryExtracted = extractToolResultFromSteps<BurstFrameSelect[]>(
    retryResult.steps,
    "selectBurstFrames"
  )
  if (!retryExtracted) {
    throw new Error(
      "Frame Selects Editor agent completed without invoking selectBurstFrames."
    )
  }

  return retryExtracted
}

/**
 * Runs the Face Variation Casting Director agent (`ToolLoopAgent` + `gpt-5.4-mini`),
 * loading `.skills/face-variation-casting-director/SKILL.md` via `bash-tool` + `just-bash`
 * and generating 10 character variants with Nano Banana Pro (`fal-ai/nano-banana-pro/edit`).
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
    selfieDataUri: resolvedSelfieDataUri,
    threadId: options.threadId,
  })

  emit?.({
    message: "Writing the Identity Anchor and 10 character looks…",
    type: "status",
  })

  const agent = new ToolLoopAgent({
    instructions: systemPrompt,
    model: openai(AGENT_MODEL_ID),
    stopWhen: stepCountIs(AGENT_MAX_STEPS),
    tools: {
      ...bashTools,
      generateFaceVariants,
      skill,
    },
  })

  const userContent = [
    {
      image: resolvedSelfieDataUri,
      type: "image" as const,
    },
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

  const initialResult = await agent.generate({
    abortSignal,
    messages: [
      {
        content: userContent,
        role: "user",
      },
    ],
  })

  const extracted = extractToolResultFromSteps<FaceVariantsBatchOutput>(
    initialResult.steps,
    "generateFaceVariants"
  )
  if (extracted) {
    return extracted
  }

  // Corrective single-step retry forcing `generateFaceVariants` if the LLM stopped early.
  const forcedAgent = new ToolLoopAgent({
    instructions: systemPrompt,
    model: openai(AGENT_MODEL_ID),
    stopWhen: stepCountIs(2),
    toolChoice: {
      toolName: "generateFaceVariants",
      type: "tool",
    },
    tools: {
      generateFaceVariants,
    },
  })

  const retryResult = await forcedAgent.generate({
    abortSignal,
    messages: [
      {
        content: userContent,
        role: "user",
      },
    ],
  })

  const retryExtracted = extractToolResultFromSteps<FaceVariantsBatchOutput>(
    retryResult.steps,
    "generateFaceVariants"
  )
  if (!retryExtracted) {
    throw new Error(
      "Face Variation Casting Director agent completed without invoking generateFaceVariants."
    )
  }

  return retryExtracted
}
