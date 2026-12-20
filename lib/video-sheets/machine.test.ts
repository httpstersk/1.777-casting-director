import { describe, expect, test } from "bun:test"

import type {
  CharacterVideoSheet,
  CharacterVoiceAudition,
} from "@/lib/pipeline/types"

import {
  canUpscaleVideoSheet,
  getReadyVoiceOptionsCount,
  getVideoSheetPlaybackUrl,
  hasVideoSheetUpscaleError,
  isVideoSheetBusy,
  isVideoSheetReady,
  isVideoSheetStale,
  isVideoSheetUpscaleReady,
  isVideoSheetUpscaling,
  isVoiceAuditionBusy,
  markVideoSheetUpscaleError,
  markVideoSheetUpscaleGenerating,
  markVideoSheetUpscaleReady,
  needsVideoSheetGeneration,
  restoreVideoSheet,
  restoreVoiceAudition,
} from "./machine"

const READY_DRAFT_VIDEO_SHEET: CharacterVideoSheet = {
  draftId: "draft-vs-01",
  draftModelId: "kling/v4.5-preview/image-to-video",
  durationSeconds: 10,
  label: "Character 01",
  prompt:
    "50/50 split-screen: left talking close-up, right simultaneous silent full-body 360 turnaround.",
  resolution: "480p",
  signatureMoveSummary: "Draws twin blades on the rear profile turn.",
  sourceSheetImageUrl: "/generated/t1/03-sheets/sheet-01.jpg",
  sourceVoiceAudioUrl: "/generated/t1/08-video-sheets/voice-01-a.mp3",
  spokenLine: "You brought two guards for a polite conversation?",
  status: "done",
  useInDirector: true,
  variantNumber: 1,
  videoModel: "kling-4.5",
  videoUrl: "/generated/t1/08-video-sheets/video-sheet-01.mp4",
}

describe("video-sheets machine", () => {
  test("derives ready, busy, stale, and playback URL states", () => {
    expect(isVideoSheetReady(READY_DRAFT_VIDEO_SHEET)).toBe(true)
    expect(isVideoSheetBusy(READY_DRAFT_VIDEO_SHEET)).toBe(false)
    expect(getVideoSheetPlaybackUrl(READY_DRAFT_VIDEO_SHEET)).toBe(
      "/generated/t1/08-video-sheets/video-sheet-01.mp4"
    )

    expect(
      isVideoSheetStale(
        READY_DRAFT_VIDEO_SHEET,
        "/generated/t1/03-sheets/sheet-01.jpg",
        "/generated/t1/08-video-sheets/voice-01-a.mp3"
      )
    ).toBe(false)
    expect(
      isVideoSheetStale(
        READY_DRAFT_VIDEO_SHEET,
        "/generated/t1/03-sheets/sheet-01-v2.jpg",
        "/generated/t1/08-video-sheets/voice-01-a.mp3"
      )
    ).toBe(true)
    expect(
      isVideoSheetStale(
        READY_DRAFT_VIDEO_SHEET,
        "/generated/t1/03-sheets/sheet-01.jpg",
        "/generated/t1/08-video-sheets/voice-01-b.mp3"
      )
    ).toBe(true)
    expect(
      isVideoSheetStale(
        READY_DRAFT_VIDEO_SHEET,
        "/generated/t1/03-sheets/sheet-01.jpg",
        "/generated/t1/08-video-sheets/voice-01-a.mp3",
        ""
      )
    ).toBe(false)
    expect(
      isVideoSheetStale(
        READY_DRAFT_VIDEO_SHEET,
        "/generated/t1/03-sheets/sheet-01.jpg",
        "/generated/t1/08-video-sheets/voice-01-a.mp3",
        "Scottish"
      )
    ).toBe(true)
    expect(
      isVideoSheetStale(
        { ...READY_DRAFT_VIDEO_SHEET, sourceVoiceAccent: "Scottish" },
        "/generated/t1/03-sheets/sheet-01.jpg",
        "/generated/t1/08-video-sheets/voice-01-a.mp3",
        "Scottish"
      )
    ).toBe(false)
    expect(
      isVideoSheetStale(
        { ...READY_DRAFT_VIDEO_SHEET, sourceVoiceAccent: "Scottish" },
        "/generated/t1/03-sheets/sheet-01.jpg",
        "/generated/t1/08-video-sheets/voice-01-a.mp3",
        "British (RP)"
      )
    ).toBe(true)
    expect(
      isVideoSheetStale(
        { ...READY_DRAFT_VIDEO_SHEET, sourceVoiceAccent: "Scottish" },
        "/generated/t1/03-sheets/sheet-01.jpg",
        "/generated/t1/08-video-sheets/voice-01-a.mp3",
        ""
      )
    ).toBe(true)

    const generating: CharacterVideoSheet = {
      ...READY_DRAFT_VIDEO_SHEET,
      status: "generating",
      videoUrl: undefined,
    }
    expect(isVideoSheetReady(generating)).toBe(false)
    expect(isVideoSheetBusy(generating)).toBe(true)

    expect(
      needsVideoSheetGeneration({
        sheet: READY_DRAFT_VIDEO_SHEET,
        sheetImageUrl: READY_DRAFT_VIDEO_SHEET.sourceSheetImageUrl,
        voiceAccent: "Scottish",
        voiceAudioUrl: READY_DRAFT_VIDEO_SHEET.sourceVoiceAudioUrl,
      })
    ).toBe(true)
    expect(
      needsVideoSheetGeneration({
        sheet: {
          ...READY_DRAFT_VIDEO_SHEET,
          sourceVoiceAccent: "Scottish",
        },
        sheetImageUrl: READY_DRAFT_VIDEO_SHEET.sourceSheetImageUrl,
        voiceAccent: "Scottish",
        voiceAudioUrl: READY_DRAFT_VIDEO_SHEET.sourceVoiceAudioUrl,
      })
    ).toBe(false)
    expect(
      needsVideoSheetGeneration({
        sheet: generating,
        sheetImageUrl: READY_DRAFT_VIDEO_SHEET.sourceSheetImageUrl,
        voiceAudioUrl: READY_DRAFT_VIDEO_SHEET.sourceVoiceAudioUrl,
      })
    ).toBe(false)
  })

  test("handles 480p draft to 1080p upscale transitions and playback swap", () => {
    expect(canUpscaleVideoSheet(READY_DRAFT_VIDEO_SHEET)).toBe(true)

    const upscaling = markVideoSheetUpscaleGenerating(
      READY_DRAFT_VIDEO_SHEET,
      1000
    )
    expect(isVideoSheetUpscaling(upscaling)).toBe(true)
    expect(isVideoSheetBusy(upscaling)).toBe(true)
    expect(canUpscaleVideoSheet(upscaling)).toBe(false)
    expect(getVideoSheetPlaybackUrl(upscaling)).toBe(
      READY_DRAFT_VIDEO_SHEET.videoUrl
    )

    const failed = markVideoSheetUpscaleError(upscaling, "Queue timeout")
    expect(hasVideoSheetUpscaleError(failed)).toBe(true)
    expect(canUpscaleVideoSheet(failed)).toBe(true)

    const completed = markVideoSheetUpscaleReady(
      upscaling,
      "/generated/t1/08-video-sheets/video-sheet-01-1080p.mp4"
    )
    expect(isVideoSheetUpscaleReady(completed)).toBe(true)
    expect(canUpscaleVideoSheet(completed)).toBe(false)
    expect(getVideoSheetPlaybackUrl(completed)).toBe(
      "/generated/t1/08-video-sheets/video-sheet-01-1080p.mp4"
    )
  })

  test("tracks voice audition busy state and restores interrupted runs", () => {
    const inFlightAudition: CharacterVoiceAudition = {
      characterRead: "Composed tactician with quiet amusement.",
      options: [
        {
          audioUrl: "/generated/t1/08-video-sheets/voice-01-a.mp3",
          durationSeconds: 5.4,
          optionId: "A",
          personaDescription:
            "Calm, collected, dryly witty strategist who rarely raises their voice.",
          sampleLine: "You brought two guards for a polite conversation?",
          seedAudioPrompt:
            'A calm, collected, dryly witty strategist speaks in a dry studio: "You brought two guards for a polite conversation?"',
          status: "ready",
          title: "Dry Strategist",
        },
        {
          optionId: "B",
          personaDescription:
            "Warm, gravelly veteran who speaks like they have all the time in the world.",
          sampleLine: "Sit down before you trip over your own certainty.",
          seedAudioPrompt:
            'A warm veteran speaks in a dry studio: "Sit down before you trip over your own certainty."',
          startedAt: 1234,
          status: "generating",
          title: "Weathered Mentor",
        },
      ],
      status: "generating",
    }

    expect(isVoiceAuditionBusy(inFlightAudition)).toBe(true)
    expect(getReadyVoiceOptionsCount(inFlightAudition)).toBe(1)

    const restored = restoreVoiceAudition(inFlightAudition)
    expect(restored?.status).toBe("done")
    expect(restored?.options[0]?.status).toBe("ready")
    expect(restored?.options[1]?.status).toBe("error")
    expect(restored?.options[1]?.error).toContain("interrupted")
    expect(isVoiceAuditionBusy(restored)).toBe(false)

    const interruptedDirecting = restoreVoiceAudition({
      options: [],
      status: "directing",
    })
    expect(interruptedDirecting?.status).toBe("error")
    expect(interruptedDirecting?.error).toContain("interrupted")
  })

  test("restores interrupted video sheets and upscales into retryable errors", () => {
    const restoredBusy = restoreVideoSheet({
      ...READY_DRAFT_VIDEO_SHEET,
      status: "generating",
      videoUrl: undefined,
    })
    expect(restoredBusy?.status).toBe("error")
    expect(restoredBusy?.error).toContain("interrupted")
    expect(restoredBusy?.useInDirector).toBe(true)

    const restoredUpscale = restoreVideoSheet(
      markVideoSheetUpscaleGenerating(READY_DRAFT_VIDEO_SHEET, 999)
    )
    expect(restoredUpscale?.status).toBe("done")
    expect(restoredUpscale?.upscaleStatus).toBe("error")
    expect(restoredUpscale?.upscaleError).toContain("interrupted")
  })
})
