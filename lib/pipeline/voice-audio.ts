import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import {
  CHARACTER_VOICE_MAX_SECONDS,
  CHARACTER_VOICE_MIN_SECONDS,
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
      await runFfmpeg([
        "-hide_banner",
        "-nostats",
        "-loglevel",
        "error",
        ...inputSecurityArgs(container),
        "-i",
        inputPath,
        "-t",
        String(CHARACTER_VOICE_MAX_SECONDS),
        ...VOICE_ENCODE_ARGS,
        "-f",
        "mp3",
        outputPath,
      ])
    } catch {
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
      category: MediaCategory.Uploads,
      extension: "mp3",
      prefix: `voice-${String(slot).padStart(2, "0")}`,
      threadId,
    })
    return { audioUrl, durationSeconds }
  } finally {
    await rm(workDir, { force: true, recursive: true })
  }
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
  maxSeconds: number
): Promise<string> {
  const source = resolveSafeGeneratedFilePath(audioUrl)
  const duration = await readMp3Duration(source)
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
 * Reads the length of a stored voice, which the render uses to share the
 * combined audio budget.
 *
 * @param audioUrl - Public `/generated/...` MP3 path.
 */
export function readStoredVoiceDuration(audioUrl: string): Promise<number> {
  return readMp3Duration(resolveSafeGeneratedFilePath(audioUrl))
}
