import { describe, expect, test } from "bun:test"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { VEED_CLEAN_AUDIO_STRENGTH } from "./constants"
import { parseFfmpegDuration, runFfmpeg } from "./ffmpeg"
import { detectAudioContainer } from "./media-security"
import { enhanceCharacterVoiceRequestSchema } from "./schemas"
import { VOICE_ENHANCE_FILTER_CHAIN } from "./voice-audio"
import {
  assertVeedQueueUrl,
  buildVeedCleanAudioPayload,
} from "./voice-enhance"

describe("veed/clean-audio voice enhancement", () => {
  test("buildVeedCleanAudioPayload requests lossless WAV with target_lufs disabled for downstream ffmpeg polish", () => {
    const payload = buildVeedCleanAudioPayload(
      "https://v3.fal.media/files/abc/voice-01.mp3"
    )
    expect(payload).toEqual({
      audio_url: "https://v3.fal.media/files/abc/voice-01.mp3",
      output_format: "wav",
      strength: VEED_CLEAN_AUDIO_STRENGTH,
      target_lufs: null,
    })
  })

  test("assertVeedQueueUrl allows queue.fal.run and rejects external hosts", () => {
    expect(
      assertVeedQueueUrl(
        "https://queue.fal.run/veed/clean-audio/requests/req-1/status",
        "status URL"
      )
    ).toBe("https://queue.fal.run/veed/clean-audio/requests/req-1/status")

    expect(() => assertVeedQueueUrl(undefined, "status URL")).toThrow()
    expect(() =>
      assertVeedQueueUrl("https://evil.example/status", "status URL")
    ).toThrow()
  })

  test("enhanceCharacterVoiceRequestSchema validates local /generated/ URLs only", () => {
    expect(
      enhanceCharacterVoiceRequestSchema.safeParse({
        audioUrl: "/generated/2026-12-18-131500/01-uploads/voice-01-abc.mp3",
        slot: 1,
        threadId: "2026-12-18-131500",
      }).success
    ).toBe(true)

    expect(
      enhanceCharacterVoiceRequestSchema.safeParse({
        audioUrl: "https://example.com/voice.mp3",
        slot: 1,
        threadId: "2026-12-18-131500",
      }).success
    ).toBe(false)
  })

  test("VOICE_ENHANCE_FILTER_CHAIN runs cleanly in ffmpeg-static and outputs valid 44.1 kHz mono MP3", async () => {
    const workDir = await mkdtemp(path.join(os.tmpdir(), "voice-enhance-test-"))
    try {
      const inputWav = path.join(workDir, "input.wav")
      const outputMp3 = path.join(workDir, "output.mp3")

      // Generate a 3-second 48 kHz mono WAV speech-band test tone (220 Hz) via lavfi.
      await runFfmpeg([
        "-hide_banner",
        "-nostats",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=220:sample_rate=48000:duration=3",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        inputWav,
      ])

      await runFfmpeg([
        "-hide_banner",
        "-nostats",
        "-loglevel",
        "error",
        "-f",
        "wav",
        "-i",
        inputWav,
        "-af",
        VOICE_ENHANCE_FILTER_CHAIN,
        "-vn",
        "-map_metadata",
        "-1",
        "-ac",
        "1",
        "-ar",
        "44100",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "128k",
        "-f",
        "mp3",
        outputMp3,
      ])

      const mp3Bytes = new Uint8Array(await readFile(outputMp3))
      expect(detectAudioContainer(mp3Bytes)).toBe("mp3")

      const probeStderr = await runFfmpeg([
        "-hide_banner",
        "-nostats",
        "-f",
        "mp3",
        "-i",
        outputMp3,
        "-f",
        "null",
        "-",
      ])
      const duration = parseFfmpegDuration(probeStderr)
      expect(duration).not.toBeNull()
      expect(duration!).toBeGreaterThanOrEqual(2.8)
      expect(duration!).toBeLessThanOrEqual(3.2)
    } finally {
      await rm(workDir, { force: true, recursive: true })
    }
  })
})
