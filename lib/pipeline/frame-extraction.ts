import { spawn } from "node:child_process"
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import ffmpegStaticPath from "ffmpeg-static"

import {
  BURST_VIDEO_DURATION_SECONDS,
  FRAME_CANDIDATE_COUNT,
} from "./constants"
import { resolveSafeGeneratedFilePath } from "./media-storage"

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
  /** Number of evenly spaced frames to extract. */
  count?: number
  /** Clip duration in seconds used to space the samples. */
  durationSeconds?: number
  /** Public `/generated/...` path or remote `http(s)` URL of the MP4. */
  videoUrl: string
}

function resolveVideoInput(videoUrl: string): string {
  if (videoUrl.startsWith("http://") || videoUrl.startsWith("https://")) {
    return videoUrl
  }
  return resolveSafeGeneratedFilePath(videoUrl)
}

function runFfmpeg(args: string[], abortSignal?: AbortSignal): Promise<void> {
  const binary = ffmpegStaticPath ?? "ffmpeg"

  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { signal: abortSignal })
    let stderr = ""
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-2_000)
    })
    child.on("error", reject)
    child.on("close", (code) => {
      if (code === 0) {
        resolve()
        return
      }
      reject(new Error(`ffmpeg exited with code ${code}: ${stderr.trim()}`))
    })
  })
}

/**
 * Samples `count` evenly spaced JPEG frames across a burst clip with ffmpeg.
 * Samples sit at the centre of each interval so the first and last frames
 * avoid cut-in/cut-out transitions.
 *
 * @param options - Video URL, optional frame count, duration, and abort signal.
 * @returns Ordered candidate frames with approximate timestamps.
 */
export async function extractCandidateFrames(
  options: ExtractCandidateFramesOptions
): Promise<ExtractedFrame[]> {
  const {
    abortSignal,
    count = FRAME_CANDIDATE_COUNT,
    durationSeconds = BURST_VIDEO_DURATION_SECONDS,
    videoUrl,
  } = options

  const input = resolveVideoInput(videoUrl)
  const interval = durationSeconds / count
  const workDir = await mkdtemp(path.join(os.tmpdir(), "burst-frames-"))

  try {
    await runFfmpeg(
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        (interval / 2).toFixed(3),
        "-i",
        input,
        "-vf",
        `fps=${(1 / interval).toFixed(4)}`,
        "-frames:v",
        String(count),
        "-q:v",
        "2",
        path.join(workDir, "frame-%03d.jpg"),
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
  } finally {
    await rm(workDir, { force: true, recursive: true })
  }
}
