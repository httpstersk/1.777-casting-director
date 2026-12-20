import { spawn } from "node:child_process"

import ffmpegStaticPath from "ffmpeg-static"

/** Number of trailing stderr characters retained in a thrown ffmpeg error. */
const FFMPEG_STDERR_TAIL_LENGTH = 2_000

/** Upper bound on stderr kept for parsing, so a noisy run cannot grow without limit. */
const FFMPEG_STDERR_MAX_LENGTH = 1_000_000

/** Protocols ffmpeg may use for a local file; nothing else is needed to read one. */
export const FFMPEG_LOCAL_PROTOCOLS = "file"

const MEDIA_DURATION_PATTERN = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/

/**
 * Runs ffmpeg to completion and resolves with everything it wrote to stderr.
 *
 * @param args - ffmpeg command-line arguments.
 * @param abortSignal - Optional signal that kills the process.
 * @throws When ffmpeg exits with a non-zero code.
 */
export function runFfmpeg(
  args: string[],
  abortSignal?: AbortSignal
): Promise<string> {
  const binary = ffmpegStaticPath ?? "ffmpeg"

  return new Promise((resolve, reject) => {
    const child = spawn(/* turbopackIgnore: true */ binary, args, {
      signal: abortSignal,
    })
    const stderr = { text: "" }
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.text.length < FFMPEG_STDERR_MAX_LENGTH) {
        stderr.text += chunk.toString()
      }
    })
    child.on("error", reject)
    child.on("close", (code) => {
      if (code === 0) {
        resolve(stderr.text)
        return
      }
      reject(
        new Error(
          `ffmpeg exited with code ${code}: ${stderr.text.slice(-FFMPEG_STDERR_TAIL_LENGTH).trim()}`
        )
      )
    })
  })
}

/**
 * Reads the `Duration:` line ffmpeg logs for an input.
 *
 * @param stderr - ffmpeg stderr output.
 * @returns Duration in seconds, or `null` when none was logged.
 */
export function parseFfmpegDuration(stderr: string): number | null {
  const match = MEDIA_DURATION_PATTERN.exec(stderr)
  if (!match) return null
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}
