import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import {
  CHARACTER_VOICE_MAX_SECONDS,
  CHARACTER_VOICE_MIN_SECONDS,
  type GeneratedMediaCategory,
  MAX_UPLOAD_BYTES,
  MediaCategory,
} from "./constants"
import {
  FFMPEG_LOCAL_PROTOCOLS,
  parseFfmpegDuration,
  runFfmpeg,
} from "./ffmpeg"
import { type AudioContainer, detectAudioContainer } from "./media-security"
import {
  persistGeneratedMedia,
  resolveMediaToDataUri,
  resolveSafeGeneratedFilePath,
} from "./media-storage"

/** ffmpeg demuxer forced for each accepted container, so a crafted file cannot select another. */
const DEMUXER_BY_CONTAINER: Record<AudioContainer, string> = {
  m4a: "mov",
  mp3: "mp3",
  wav: "wav",
}

/** Audio flags shared by every MP3 this module writes: small mono speech, no tags. */
const VOICE_ENCODE_ARGS = [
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
]

/**
 * Speech-clarity DSP chain applied after VEED Clean Audio denoising:
 * removes sub-80 Hz rumble, reduces boxy 280 Hz room mud, lifts muffled
 * consonant presence (3.2 kHz) and gentle air (7.5 kHz), levels syllable
 * dynamics, and normalizes loudness to -16 LUFS (-1.5 dBTP true peak).
 */
export const VOICE_ENHANCE_FILTER_CHAIN = [
  "highpass=f=80",
  "equalizer=f=280:t=q:w=1.2:g=-2",
  "equalizer=f=3200:t=q:w=1.1:g=2.5",
  "highshelf=f=7500:g=1.5",
  "acompressor=threshold=-20dB:ratio=2.5:attack=10:release=120:makeup=1",
  "loudnorm=I=-16:TP=-1.5:LRA=11",
].join(",")

/** A voice upload the user can fix (wrong format, too short, unreadable); its message is safe to show. */
export class VoiceUploadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "VoiceUploadError"
  }
}

/** Options for {@link persistCharacterVoice}. */
export interface PersistCharacterVoiceOptions {
  /** Base64 `data:` URI of the uploaded MP3, WAV, or M4A. */
  dataUri: string
  /** Cast slot the voice belongs to, used in the stored filename. */
  slot: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** A stored character voice. */
export interface PersistedCharacterVoice {
  /** Public `/generated/...` URL of the converted MP3. */
  audioUrl: string
  /** Length of the stored MP3 in seconds. */
  durationSeconds: number
}

function inputSecurityArgs(container: AudioContainer): string[] {
  return [
    "-protocol_whitelist",
    FFMPEG_LOCAL_PROTOCOLS,
    "-f",
    DEMUXER_BY_CONTAINER[container],
  ]
}

function decodeAudioDataUri(dataUri: string): Uint8Array {
  const match = /^data:[^;,]+;base64,([\s\S]+)$/.exec(dataUri)
  if (!match) {
    throw new VoiceUploadError(
      "Invalid base64 data URI provided for the voice upload."
    )
  }
  const bytes = new Uint8Array(Buffer.from(match[1] ?? "", "base64"))
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new VoiceUploadError(
      `Voice upload exceeds the ${MAX_UPLOAD_BYTES} byte size limit.`
    )
  }
  return bytes
}

async function readMp3Duration(filePath: string): Promise<number> {
  const stderr = await runFfmpeg([
    "-hide_banner",
    "-nostats",
    "-protocol_whitelist",
    FFMPEG_LOCAL_PROTOCOLS,
    "-f",
    "mp3",
    "-i",
    filePath,
    "-f",
    "null",
    "-",
  ])
  const duration = parseFfmpegDuration(stderr)
  if (duration === null)
    throw new Error("Could not read the voice file's length.")
  return duration
}

/** Options for {@link normalizeAndPersistVoiceBytes}. */
export interface NormalizeAndPersistVoiceBytesOptions {
  /** Optional abort signal to cancel ffmpeg conversion. */
  abortSignal?: AbortSignal
  /** Optional ffmpeg `-af` audio filter graph applied before MP3 encoding. */
  audioFilter?: string
  /** Raw MP3, WAV, or M4A audio bytes. */
  bytes: Uint8Array
  /** Target category folder under `public/generated/<threadId>/`. Defaults to uploads. */
  category?: GeneratedMediaCategory
  /** Optional fal request payload saved as `.json`/`.txt` sidecars next to the MP3. */
  requestPayload?: unknown
  /** Descriptive filename prefix (e.g. `voice-01` or `voice-opt-01-a`). */
  prefix: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/**
 * Validates raw audio bytes (MP3, WAV, or M4A), converts them to a small mono
 * MP3 capped at {@link CHARACTER_VOICE_MAX_SECONDS}, verifies the length meets
 * {@link CHARACTER_VOICE_MIN_SECONDS}, and persists the result locally.
 */
export async function normalizeAndPersistVoiceBytes(
  options: NormalizeAndPersistVoiceBytesOptions
): Promise<PersistedCharacterVoice> {
  const {
    abortSignal,
    audioFilter,
    bytes,
    category = MediaCategory.Uploads,
    requestPayload,
    prefix,
    threadId,
  } = options
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new VoiceUploadError(
      `Voice upload exceeds the ${MAX_UPLOAD_BYTES} byte size limit.`
    )
  }
  const container = detectAudioContainer(bytes)
  if (!container) {
    throw new VoiceUploadError("Voice must be an MP3, WAV, or M4A audio file.")
  }

  const workDir = await mkdtemp(path.join(os.tmpdir(), "character-voice-"))
  try {
    const inputPath = path.join(workDir, "input")
    const outputPath = path.join(workDir, "voice.mp3")
    await writeFile(inputPath, bytes)

    try {
      await runFfmpeg(
        [
          "-hide_banner",
          "-nostats",
          "-loglevel",
          "error",
          ...inputSecurityArgs(container),
          "-i",
          inputPath,
          "-t",
          String(CHARACTER_VOICE_MAX_SECONDS),
          ...(audioFilter ? ["-af", audioFilter] : []),
          ...VOICE_ENCODE_ARGS,
          "-f",
          "mp3",
          outputPath,
        ],
        abortSignal
      )
    } catch (error) {
      if (abortSignal?.aborted) throw error
      throw new VoiceUploadError(
        "Could not read audio from this file. Try another MP3, WAV, or M4A."
      )
    }

    const durationSeconds = Number(
      (await readMp3Duration(outputPath)).toFixed(2)
    )
    if (durationSeconds < CHARACTER_VOICE_MIN_SECONDS) {
      throw new VoiceUploadError(
        `Voice must be at least ${CHARACTER_VOICE_MIN_SECONDS} seconds long.`
      )
    }

    const audioUrl = await persistGeneratedMedia({
      bytes: new Uint8Array(await readFile(outputPath)),
      category,
      extension: "mp3",
      requestPayload,
      mediaType: "audio/mpeg",
      prefix,
      threadId,
    })
    return { audioUrl, durationSeconds }
  } finally {
    await rm(workDir, { force: true, recursive: true })
  }
}

/**
 * Validates an uploaded voice, converts it to a small mono MP3 capped at
 * {@link CHARACTER_VOICE_MAX_SECONDS}, and stores it under the thread's uploads.
 *
 * The container comes from the file's bytes, not its declared type, and ffmpeg
 * is pinned to that demuxer and to local files only.
 *
 * @param options - Data URI, cast slot, and optional thread.
 * @returns The stored MP3's public URL and real duration.
 * @throws When the file is not MP3, WAV, or M4A audio, or is shorter than {@link CHARACTER_VOICE_MIN_SECONDS}.
 */
export async function persistCharacterVoice(
  options: PersistCharacterVoiceOptions
): Promise<PersistedCharacterVoice> {
  const { dataUri, slot, threadId } = options
  const bytes = decodeAudioDataUri(dataUri)
  return normalizeAndPersistVoiceBytes({
    bytes,
    category: MediaCategory.Uploads,
    prefix: `voice-${String(slot).padStart(2, "0")}`,
    threadId,
  })
}

/**
 * Reads a stored voice as a data URI, cut to at most `maxSeconds`. The cut is
 * an ffmpeg stream copy of the temp output, so the stored file is untouched.
 *
 * @param audioUrl - Public `/generated/...` MP3 path.
 * @param maxSeconds - Seconds this voice may use in the render.
 * @returns A `data:audio/mpeg` URI.
 */
export async function readVoiceDataUri(
  audioUrl: string,
  maxSeconds: number,
  knownDurationSeconds?: number
): Promise<string> {
  const source = resolveSafeGeneratedFilePath(audioUrl)
  const duration = knownDurationSeconds ?? (await readMp3Duration(source))
  if (maxSeconds >= duration - 0.05) return resolveMediaToDataUri(audioUrl)

  const workDir = await mkdtemp(path.join(os.tmpdir(), "character-voice-cut-"))
  try {
    const outputPath = path.join(workDir, "cut.mp3")
    await runFfmpeg([
      "-hide_banner",
      "-nostats",
      "-loglevel",
      "error",
      "-protocol_whitelist",
      FFMPEG_LOCAL_PROTOCOLS,
      "-f",
      "mp3",
      "-i",
      source,
      "-t",
      maxSeconds.toFixed(2),
      "-c",
      "copy",
      "-f",
      "mp3",
      outputPath,
    ])
    const cut = await readFile(outputPath)
    return `data:audio/mpeg;base64,${cut.toString("base64")}`
  } finally {
    await rm(workDir, { force: true, recursive: true })
  }
}

/**
 * Reads the raw bytes of a stored `/generated/...` character voice MP3.
 *
 * @param audioUrl - Public `/generated/...` MP3 path.
 */
export async function readStoredVoiceBytes(
  audioUrl: string
): Promise<Uint8Array> {
  const source = resolveSafeGeneratedFilePath(audioUrl)
  const bytes = new Uint8Array(await readFile(source))
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new VoiceUploadError(
      `Voice file exceeds the ${MAX_UPLOAD_BYTES} byte size limit.`
    )
  }
  return bytes
}

/**
 * Reads the length of a stored voice, which the render uses to share the
 * combined audio budget.
 *
 * @param audioUrl - Public `/generated/...` MP3 path.
 */
export function readStoredVoiceDuration(audioUrl: string): Promise<number> {
  return readMp3Duration(resolveSafeGeneratedFilePath(audioUrl))
}

async function readMp4Duration(
  filePath: string,
  abortSignal?: AbortSignal
): Promise<number> {
  const stderr = await runFfmpeg(
    [
      "-hide_banner",
      "-nostats",
      "-protocol_whitelist",
      FFMPEG_LOCAL_PROTOCOLS,
      "-f",
      "mp4",
      "-i",
      filePath,
      "-f",
      "null",
      "-",
    ],
    abortSignal
  )
  const duration = parseFfmpegDuration(stderr)
  if (duration === null) {
    throw new Error("Could not read the video sheet's length.")
  }
  return duration
}

/**
 * Reads the length in seconds of a stored `/generated/...` MP4 video sheet,
 * used to share a video model's combined reference-video duration budget.
 */
export function readStoredVideoDuration(videoUrl: string): Promise<number> {
  return readMp4Duration(resolveSafeGeneratedFilePath(videoUrl))
}

/**
 * Reads a stored `/generated/...` MP4 video sheet as raw bytes, trimmed via
 * stream copy to at most `maxSeconds` when multiple cast video sheets exceed
 * the model's combined duration ceiling. The stored file is never modified.
 */
export async function readTrimmedVideoBytes(
  videoUrl: string,
  maxSeconds: number,
  abortSignal?: AbortSignal,
  knownDurationSeconds?: number
): Promise<Uint8Array> {
  const source = resolveSafeGeneratedFilePath(videoUrl)
  const duration =
    knownDurationSeconds ?? (await readMp4Duration(source, abortSignal))
  if (maxSeconds >= duration - 0.05) {
    return new Uint8Array(await readFile(source))
  }

  const workDir = await mkdtemp(path.join(os.tmpdir(), "video-sheet-cut-"))
  try {
    const outputPath = path.join(workDir, "cut.mp4")
    await runFfmpeg(
      [
        "-hide_banner",
        "-nostats",
        "-loglevel",
        "error",
        "-protocol_whitelist",
        FFMPEG_LOCAL_PROTOCOLS,
        "-f",
        "mp4",
        "-i",
        source,
        "-t",
        maxSeconds.toFixed(2),
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        "-f",
        "mp4",
        outputPath,
      ],
      abortSignal
    )
    return new Uint8Array(await readFile(outputPath))
  } finally {
    await rm(workDir, { force: true, recursive: true })
  }
}
