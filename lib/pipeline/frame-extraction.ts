import { mkdtemp, readdir, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { runWithConcurrency } from "@/lib/utils/concurrency"

import {
  BURST_VIDEO_DURATION_SECONDS,
  FRAME_CANDIDATE_COUNT,
  FRAME_CANDIDATE_MAX,
} from "./constants"
import {
  FFMPEG_LOCAL_PROTOCOLS,
  parseFfmpegDuration,
  runFfmpeg,
} from "./ffmpeg"
import { assertAllowedRemoteMediaUrl } from "./media-security"
import { resolveSafeGeneratedFilePath } from "./media-storage"

/** Quality setting passed to ffmpeg's `-q:v` JPEG encoder flag (2 is visually lossless). */
const FFMPEG_JPEG_QUALITY = "2"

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

/** `ffmpeg -frames:v` output filename pattern for evenly sampled candidate frames. */
const FFMPEG_FRAME_FILENAME_PATTERN = "frame-%03d.jpg"

/**
 * ffmpeg `scene` score above which a frame counts as a cut. Seedance smash cuts
 * between near-identical crops of one frozen instant score low, so 0.3 missed
 * cuts that 0.15 caught on real clips.
 */
const SCENE_CUT_THRESHOLD = 0.15

/** Segments shorter than this (~2 frames at 24fps) are transition flashes between cuts, not shots. */
const MIN_SEGMENT_SECONDS = 0.08

/** Fewer detected cuts than this means the clip is treated as having no usable cut structure. */
const MIN_DETECTED_CUTS = 2

/** Parallel ffmpeg processes used to grab one still per shot. */
const FRAME_GRAB_CONCURRENCY = 4

const SCENE_CUT_TIME_PATTERN = /pts_time:(\d+(?:\.\d+)?)/g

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
  /** Clip duration in seconds, used when the container does not report one. */
  durationSeconds?: number
  /** Number of evenly spaced frames sampled when no cuts can be detected. */
  fallbackCount?: number
  /** Upper bound on candidate frames extracted from detected cuts. */
  maxCandidates?: number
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

  return { cutTimes, durationSeconds: parseFfmpegDuration(stderr) }
}

/**
 * Turns cut timestamps into the shots between them. Shots too short to be a
 * real crop are dropped, and if there are more than the candidate cap the
 * longest (most settled) shots win.
 */
function buildSegments(
  cutTimes: number[],
  durationSeconds: number,
  maxCandidates: number = FRAME_CANDIDATE_MAX
): Segment[] {
  const boundaries = [0, ...cutTimes, durationSeconds]
  const segments = boundaries.slice(1).flatMap((endSeconds, index) => {
    const startSeconds = boundaries[index]
    return endSeconds - startSeconds >= MIN_SEGMENT_SECONDS
      ? [{ endSeconds, startSeconds }]
      : []
  })

  if (segments.length <= maxCandidates) return segments

  return segments
    .toSorted(
      (a, b) => b.endSeconds - b.startSeconds - (a.endSeconds - a.startSeconds)
    )
    .slice(0, maxCandidates)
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
    .toSorted()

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
    maxCandidates = FRAME_CANDIDATE_MAX,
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
      durationSeconds,
      maxCandidates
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
