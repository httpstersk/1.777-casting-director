import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { chmod, mkdir, rename, unlink, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { FAL_API_KEY_MAX_LENGTH } from "./constants"

const CREDENTIALS_DIR_NAME = "1.777-casting-director"
const CREDENTIALS_FILE_NAME = "credentials.json"

/** Rejects whitespace and ASCII control characters that cannot appear in an HTTP `Authorization` header. */
const INVALID_FAL_API_KEY_CHARS = /[\u0000-\u0020\u007F]/

/** Where the active server-side fal.ai API key comes from. */
export type FalKeySource = "env" | "none" | "ui"

/** Safe, non-secret readiness status returned to the browser for fal.ai credentials. */
export interface FalKeyStatus {
  /** True when either a UI-saved override or `FAL_API_KEY` / `FAL_KEY` is configured. */
  available: boolean
  /** True when `FAL_API_KEY` or `FAL_KEY` is present in the server environment. */
  hasEnvKey: boolean
  /** True when a local override has been saved from the studio UI. */
  hasUiKey: boolean
  /** Non-sensitive masked preview (e.g. `••••1a2b`) of the active key, when available. */
  maskedKey?: string
  /** Active credential source (`"ui"` overrides `"env"`). */
  source: FalKeySource
}

/**
 * Safe, user-actionable error thrown when no fal.ai API key is configured.
 * `handleRouteError` surfaces {@link publicMessage} directly so the client can
 * guide the user to the top-right fal API control.
 */
export class FalApiKeyMissingError extends Error {
  readonly httpStatus = 400
  readonly publicMessage: string

  constructor(
    message = "fal.ai API key is missing. Add it in the top-right fal API control or set the FAL_API_KEY / FAL_KEY environment variable."
  ) {
    super(message)
    this.name = "FalApiKeyMissingError"
    this.publicMessage = message
  }
}

/** Type guard for {@link FalApiKeyMissingError}. */
export function isFalApiKeyMissingError(
  error: unknown
): error is FalApiKeyMissingError {
  return error instanceof FalApiKeyMissingError
}

interface StoredCredentialsFile {
  falApiKey?: unknown
  [key: string]: unknown
}

/**
 * Resolves the local server-side credentials file path.
 *
 * Uses `CASTING_DIRECTOR_CREDENTIALS_PATH` when set (primarily for tests),
 * otherwise `<configDir>/1.777-casting-director/credentials.json` outside the
 * repository so secrets never enter the git working tree or trigger Next.js
 * `.env.local` dev reloads.
 */
export function resolveCredentialsFilePath(explicitPath?: string): string {
  const override =
    explicitPath?.trim() || process.env.CASTING_DIRECTOR_CREDENTIALS_PATH?.trim()
  if (override) return path.resolve(override)

  const configRoot =
    process.platform === "win32"
      ? process.env.APPDATA?.trim() || path.join(os.homedir(), ".config")
      : process.env.XDG_CONFIG_HOME?.trim() || path.join(os.homedir(), ".config")

  return path.join(configRoot, CREDENTIALS_DIR_NAME, CREDENTIALS_FILE_NAME)
}

/**
 * Trims and validates a candidate fal.ai API key, returning `undefined` when
 * empty, oversized, or containing whitespace / control characters.
 */
export function normalizeFalApiKey(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined
  const trimmed = raw.trim()
  if (
    !trimmed ||
    trimmed.length > FAL_API_KEY_MAX_LENGTH ||
    INVALID_FAL_API_KEY_CHARS.test(trimmed)
  ) {
    return undefined
  }
  return trimmed
}

/** Returns a short masked hint showing at most the trailing 4 characters. */
export function maskFalApiKey(apiKey: string): string {
  return apiKey.length >= 8 ? `••••${apiKey.slice(-4)}` : "••••"
}

function readCredentialsObjectSync(filePath: string): StoredCredentialsFile {
  try {
    const raw = readFileSync(filePath, "utf8")
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as StoredCredentialsFile
    }
  } catch {
    // Missing file or malformed JSON: treat as empty.
  }
  return {}
}

async function writeCredentialsObjectAtomic(
  filePath: string,
  payload: StoredCredentialsFile
): Promise<void> {
  const dir = path.dirname(filePath)
  await mkdir(dir, { mode: 0o700, recursive: true })
  await chmod(dir, 0o700).catch(() => undefined)

  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`
  const serialized = `${JSON.stringify(payload, null, 2)}\n`

  try {
    await writeFile(tempPath, serialized, { encoding: "utf8", mode: 0o600 })
    await chmod(tempPath, 0o600).catch(() => undefined)
    await rename(tempPath, filePath)
    await chmod(filePath, 0o600).catch(() => undefined)
  } catch (error) {
    await unlink(tempPath).catch(() => undefined)
    throw error
  }
}

/** Reads the fal.ai API key configured via environment variables (`FAL_API_KEY`, then `FAL_KEY`). */
export function readEnvFalApiKey(): string | undefined {
  return (
    normalizeFalApiKey(process.env.FAL_API_KEY) ??
    normalizeFalApiKey(process.env.FAL_KEY)
  )
}

/** Reads the UI-saved local fal.ai API key override from disk, or `undefined` when unset. */
export function readSavedFalApiKey(filePath?: string): string | undefined {
  const resolvedPath = resolveCredentialsFilePath(filePath)
  const stored = readCredentialsObjectSync(resolvedPath)
  return normalizeFalApiKey(stored.falApiKey)
}

/**
 * Resolves the active fal.ai API key in precedence order:
 * 1. Local key saved from the studio UI (`credentials.json`)
 * 2. `FAL_API_KEY` environment variable
 * 3. `FAL_KEY` environment variable
 */
export function resolveFalApiKey(filePath?: string): string | undefined {
  return readSavedFalApiKey(filePath) ?? readEnvFalApiKey()
}

/** Returns safe, non-secret status metadata about the configured fal.ai API key. */
export function getFalKeyStatus(filePath?: string): FalKeyStatus {
  const uiKey = readSavedFalApiKey(filePath)
  const envKey = readEnvFalApiKey()
  const activeKey = uiKey ?? envKey
  const source: FalKeySource = uiKey ? "ui" : envKey ? "env" : "none"

  return {
    available: Boolean(activeKey),
    hasEnvKey: Boolean(envKey),
    hasUiKey: Boolean(uiKey),
    ...(activeKey ? { maskedKey: maskFalApiKey(activeKey) } : {}),
    source,
  }
}

/**
 * Persists a UI-entered fal.ai API key to the local `0600` credentials file
 * and returns the updated safe status.
 */
export async function saveFalApiKey(
  rawKey: string,
  filePath?: string
): Promise<FalKeyStatus> {
  const normalized = normalizeFalApiKey(rawKey)
  if (!normalized) {
    throw new Error("fal.ai API key must not be empty or contain spaces.")
  }

  const resolvedPath = resolveCredentialsFilePath(filePath)
  const existing = readCredentialsObjectSync(resolvedPath)
  await writeCredentialsObjectAtomic(resolvedPath, {
    ...existing,
    falApiKey: normalized,
  })

  return getFalKeyStatus(resolvedPath)
}

/**
 * Removes any UI-saved fal.ai API key override from the local credentials file
 * and returns the updated safe status (falling back to env if configured).
 */
export async function clearSavedFalApiKey(
  filePath?: string
): Promise<FalKeyStatus> {
  const resolvedPath = resolveCredentialsFilePath(filePath)
  const existing = readCredentialsObjectSync(resolvedPath)

  if ("falApiKey" in existing) {
    const remaining: StoredCredentialsFile = { ...existing }
    delete remaining.falApiKey

    if (Object.keys(remaining).length === 0) {
      await unlink(resolvedPath).catch((error: NodeJS.ErrnoException) => {
        if (error?.code !== "ENOENT") throw error
      })
    } else {
      await writeCredentialsObjectAtomic(resolvedPath, remaining)
    }
  }

  return getFalKeyStatus(resolvedPath)
}
