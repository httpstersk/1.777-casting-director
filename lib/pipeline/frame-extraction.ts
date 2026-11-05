import { spawn } from "node:child_process"
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import ffmpegStaticPath from "ffmpeg-static"

import { runWithConcurrency } from "@/lib/utils/concurrency"

import {
  BURST_VIDEO_DURATION_SECONDS,
  FRAME_CANDIDATE_COUNT,
  FRAME_CANDIDATE_MAX,
} from "./constants"
import { assertAllowedRemoteMediaUrl } from "./media-security"
import { resolveSafeGeneratedFilePath } from "./media-storage"

/** Quality setting passed to ffmpeg's `-q:v` JPEG encoder flag (2 is visually lossless). */
const FFMPEG_JPEG_QUALITY = "2"

/** Protocols ffmpeg may use for a local clip; nothing else is needed to read one file. */
const FFMPEG_LOCAL_PROTOCOLS = "file"

/** Protocols ffmpeg may use for an allowlisted remote clip. */
const FFMPEG_REMOTE_PROTOCOLS = "https,tls,tcp"

/**
 * Input flags that restrict ffmpeg to the protocols the input needs and force
 * the MP4 demuxer, so a crafted playlist (HLS/concat) cannot pull in other
 * files or hosts even if it passes the magic-byte check.
 */
function inputSecurityArgs(input: string): string[] {
  const protocols = input.startsWith("https://")
    ? FFMPEG_REMOTE_PROTOCOLS
    : FFMPEG_LOCAL_PROTOCOLS
  return ["-protocol_whitelist", protocols, "-f", "mp4"]
}

/** Number of trailing stderr characters retained in a thrown ffmpeg error. */
const FFMPEG_STDERR_TAIL_LENGTH = 2_000

/** Upper bound on stderr kept for parsing cut timestamps, so a noisy run cannot grow without limit. */
const FFMPEG_STDERR_MAX_LENGTH = 1_000_000

/** `ffmpeg -frames:v` output filename pattern for evenly sampled candidate frames. */
const FFMPEG_FRAME_FILENAME_PATTERN = "frame-%03d.jpg"

/**
 * ffmpeg `scene` score above which a frame counts as a cut. Seedance smash cuts
 * between near-identical crops of one frozen instant score low, so 0.3 missed
 * cuts that 0.15 caught on real clips.
 */
const SCENE_CUT_THRESHOLD = 0.15

/** Segments shorter than this are transition flashes between cuts, not shots. */
const MIN_SEGMENT_SECONDS = 0.1

/** Fewer detected cuts than this means the clip is treated as having no usable cut structure. */
const MIN_DETECTED_CUTS = 2

/** Parallel ffmpeg processes used to grab one still per shot. */
const FRAME_GRAB_CONCURRENCY = 4

const SCENE_CUT_TIME_PATTERN = /pts_time:(\d+(?:\.\d+)?)/g
const CLIP_DURATION_PATTERN = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/

/** A single candidate still pulled from a burst clip. */
export interface ExtractedFrame {
  /** JPEG bytes at the clip's native resolution. */
  bytes: Uint8Array
  /** 0-based candidate index in extraction order. */
  frameIndex: number
  /** Approximate source timestamp in seconds. */
  timestampSeconds: number
}

/** Options for {@link extractCandidateFrames}. */
export interface ExtractCandidateFramesOptions {
  /** Optional abort signal that kills the ffmpeg process. */
  abortSignal?: AbortSignal
  /** Number of evenly spaced frames sampled when no cuts can be detected. */
  fallbackCount?: number
  /** Clip duration in seconds, used when the container does not report one. */
  durationSeconds?: number
  /** Public `/generated/...` path or remote `http(s)` URL of the MP4. */
  videoUrl: string
}

interface Segment {
  endSeconds: number
  startSeconds: number
}

function resolveVideoInput(videoUrl: string): string {
  if (videoUrl.startsWith("https://")) {
    assertAllowedRemoteMediaUrl(videoUrl)
    return videoUrl
  }
  return resolveSafeGeneratedFilePath(videoUrl)
}

/** Runs ffmpeg to completion and resolves with everything it wrote to stderr. */
function runFfmpeg(args: string[], abortSignal?: AbortSignal): Promise<string> {
  const binary = ffmpegStaticPath ?? "ffmpeg"

  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { signal: abortSignal })
    let stderr = ""
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < FFMPEG_STDERR_MAX_LENGTH) stderr += chunk.toString()
    })
    child.on("error", reject)
    child.on("close", (code) => {
      if (code === 0) {
        resolve(stderr)
        return
      }
      reject(
        new Error(
          `ffmpeg exited with code ${code}: ${stderr.slice(-FFMPEG_STDERR_TAIL_LENGTH).trim()}`
        )
      )
    })
  })
}

/**
 * Finds where each new shot begins in a clip and the clip's real duration.
 * ffmpeg's `select` filter only passes frames whose scene score beats the
 * threshold, and `showinfo` logs their timestamps to stderr.
 */
async function detectCuts(
  input: string,
  abortSignal?: AbortSignal
): Promise<{ cutTimes: number[]; durationSeconds: number | null }> {
  const stderr = await runFfmpeg(
    [
      "-hide_banner",
      "-nostats",
      ...inputSecurityArgs(input),
      "-i",
      input,
      "-an",
      "-vf",
      `select='gt(scene,${SCENE_CUT_THRESHOLD})',showinfo`,
      "-f",
      "null",
      "-",
    ],
    abortSignal
  )

  const cutTimes = [...stderr.matchAll(SCENE_CUT_TIME_PATTERN)]
    .map((match) => Number(match[1]))
    .filter((time) => Number.isFinite(time) && time > 0)

  const duration = CLIP_DURATION_PATTERN.exec(stderr)
  const durationSeconds = duration
    ? Number(duration[1]) * 3600 +
      Number(duration[2]) * 60 +
      Number(duration[3])
    : null

  return { cutTimes, durationSeconds }
}

/**
 * Turns cut timestamps into the shots between them. Shots too short to be a
 * real crop are dropped, and if there are more than the candidate cap the
 * longest (most settled) shots win.
 */
function buildSegments(cutTimes: number[], durationSeconds: number): Segment[] {
  const boundaries = [0, ...cutTimes, durationSeconds]
  const segments: Segment[] = []

  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const startSeconds = boundaries[index]
    const endSeconds = boundaries[index + 1]
    if (endSeconds - startSeconds >= MIN_SEGMENT_SECONDS) {
      segments.push({ endSeconds, startSeconds })
    }
  }

  if (segments.length <= FRAME_CANDIDATE_MAX) return segments

  return segments
    .toSorted(
      (a, b) => b.endSeconds - b.startSeconds - (a.endSeconds - a.startSeconds)
    )
    .slice(0, FRAME_CANDIDATE_MAX)
    .toSorted((a, b) => a.startSeconds - b.startSeconds)
}

async function grabFrameAt(
  input: string,
  seconds: number,
  outputPath: string,
  abortSignal?: AbortSignal
): Promise<Uint8Array> {
  await runFfmpeg(
    [
      "-hide_banner",
      "-loglevel",
      "error",
      ...inputSecurityArgs(input),
      "-ss",
      seconds.toFixed(3),
      "-i",
      input,
      "-frames:v",
      "1",
      "-q:v",
      FFMPEG_JPEG_QUALITY,
      "-update",
      "1",
      outputPath,
    ],
    abortSignal
  )
  return new Uint8Array(await readFile(outputPath))
}

/**
 * Samples `count` evenly spaced JPEG frames across a clip. Samples sit at the
 * centre of each interval so the first and last frames avoid cut-in/cut-out
 * transitions.
 */
async function sampleEvenFrames(
  input: string,
  workDir: string,
  count: number,
  durationSeconds: number,
  abortSignal?: AbortSignal
): Promise<ExtractedFrame[]> {
  const interval = durationSeconds / count

  await runFfmpeg(
    [
      "-hide_banner",
      "-loglevel",
      "error",
      ...inputSecurityArgs(input),
      "-ss",
      (interval / 2).toFixed(3),
      "-i",
      input,
      "-vf",
      `fps=${(1 / interval).toFixed(4)}`,
      "-frames:v",
      String(count),
      "-q:v",
      FFMPEG_JPEG_QUALITY,
      path.join(workDir, FFMPEG_FRAME_FILENAME_PATTERN),
    ],
    abortSignal
  )

  const files = (await readdir(workDir))
    .filter((file) => file.endsWith(".jpg"))
    .sort()

  return Promise.all(
    files.map(async (file, frameIndex) => ({
      bytes: new Uint8Array(await readFile(path.join(workDir, file))),
      frameIndex,
      timestampSeconds: Number(
        (interval / 2 + frameIndex * interval).toFixed(2)
      ),
    }))
  )
}

/**
 * Pulls one still from the middle of every shot in a burst clip, so each
 * returned frame is a different cut. Shots are found with ffmpeg scene
 * detection. When fewer than two cuts are detected, falls back to evenly
 * spaced samples.
 *
 * @param options - Video URL, fallback sample count, duration, and abort signal.
 * @returns Ordered candidate frames with approximate timestamps.
 */
export async function extractCandidateFrames(
  options: ExtractCandidateFramesOptions
): Promise<ExtractedFrame[]> {
  const {
    abortSignal,
    durationSeconds: fallbackDurationSeconds = BURST_VIDEO_DURATION_SECONDS,
    fallbackCount = FRAME_CANDIDATE_COUNT,
    videoUrl,
  } = options

  const input = resolveVideoInput(videoUrl)
  const workDir = await mkdtemp(path.join(os.tmpdir(), "burst-frames-"))

  try {
    const { cutTimes, durationSeconds: detectedDuration } = await detectCuts(
      input,
      abortSignal
    )
    const durationSeconds = detectedDuration ?? fallbackDurationSeconds

    if (cutTimes.length < MIN_DETECTED_CUTS) {
      return await sampleEvenFrames(
        input,
        workDir,
        fallbackCount,
        durationSeconds,
        abortSignal
      )
    }

    const segments = buildSegments(
      cutTimes.filter((time) => time < durationSeconds),
      durationSeconds
    )

    return await runWithConcurrency(
      segments,
      FRAME_GRAB_CONCURRENCY,
      async (segment, frameIndex) => {
        const midpoint = (segment.startSeconds + segment.endSeconds) / 2
        return {
          bytes: await grabFrameAt(
            input,
            midpoint,
            path.join(
              workDir,
              `shot-${String(frameIndex).padStart(3, "0")}.jpg`
            ),
            abortSignal
          ),
          frameIndex,
          timestampSeconds: Number(midpoint.toFixed(2)),
        }
      }
    )
  } finally {
    await rm(workDir, { force: true, recursive: true })
  }
}
