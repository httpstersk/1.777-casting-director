import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { chmod, mkdir, rename, unlink, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { FAL_API_KEY_MAX_LENGTH } from "../constants"
import {
  MEDIA_PROVIDER_IDS,
  MEDIA_PROVIDERS,
  type MediaProviderId,
} from "./provider-ids"

const CREDENTIALS_DIR_NAME = "1.777-casting-director"
const CREDENTIALS_FILE_NAME = "credentials.json"

/** Rejects whitespace and ASCII control characters that cannot appear in an HTTP header value. */
const INVALID_KEY_CHARS = /[\u0000-\u0020\u007F]/

/** Where the active server-side key comes from. */
export type ProviderKeySource = "env" | "none" | "ui"

/** Safe, non-secret readiness status returned to the browser for one provider. */
export interface ProviderKeyStatus {
  available: boolean
  hasEnvKey: boolean
  hasUiKey: boolean
  /** Non-sensitive masked preview (e.g. `••••1a2b`) of the active key. */
  maskedKey?: string
  source: ProviderKeySource
}

/**
 * Safe, user-actionable error thrown when a provider has no key. `handleRouteError`
 * surfaces {@link publicMessage} so the client can point at the key control.
 */
export class ProviderApiKeyMissingError extends Error {
  readonly httpStatus = 400
  readonly provider: MediaProviderId
  readonly publicMessage: string

  constructor(provider: MediaProviderId, message?: string) {
    const info = MEDIA_PROVIDERS[provider]
    const resolved =
      message ??
      `${info.label} ${info.keyLabel} is missing. Add it in the top-right provider control or set the ${info.envVars.join(" / ")} environment variable.`
    super(resolved)
    this.name = "ProviderApiKeyMissingError"
    this.provider = provider
    this.publicMessage = resolved
  }
}

export function isProviderApiKeyMissingError(
  error: unknown
): error is ProviderApiKeyMissingError {
  return error instanceof ProviderApiKeyMissingError
}

interface StoredCredentialsFile {
  [key: string]: unknown
}

/**
 * Resolves the local server-side credentials file path. Uses
 * `CASTING_DIRECTOR_CREDENTIALS_PATH` when set (primarily for tests), otherwise
 * `<configDir>/1.777-casting-director/credentials.json` outside the repository.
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

/** Trims and validates a candidate key, returning `undefined` when empty, oversized, or containing whitespace / control characters. */
export function normalizeProviderApiKey(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined
  const trimmed = raw.trim()
  if (
    !trimmed ||
    trimmed.length > FAL_API_KEY_MAX_LENGTH ||
    INVALID_KEY_CHARS.test(trimmed)
  ) {
    return undefined
  }
  return trimmed
}

/** Returns a short masked hint showing at most the trailing 4 characters. */
export function maskProviderApiKey(apiKey: string): string {
  return apiKey.length >= 8 ? `••••${apiKey.slice(-4)}` : "••••"
}

function readCredentialsObjectSync(filePath: string): StoredCredentialsFile {
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, "utf8"))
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

/** Reads the key from the provider's environment variables, in precedence order. */
export function readEnvProviderApiKey(
  provider: MediaProviderId
): string | undefined {
  for (const name of MEDIA_PROVIDERS[provider].envVars) {
    const key = normalizeProviderApiKey(process.env[name])
    if (key) return key
  }
  return undefined
}

/** Reads the UI-saved local key from disk, or `undefined` when unset. */
export function readSavedProviderApiKey(
  provider: MediaProviderId,
  filePath?: string
): string | undefined {
  const stored = readCredentialsObjectSync(resolveCredentialsFilePath(filePath))
  return normalizeProviderApiKey(stored[MEDIA_PROVIDERS[provider].storedKeyField])
}

/** Resolves the active key: the UI-saved key first, then the environment. */
export function resolveProviderApiKey(
  provider: MediaProviderId,
  filePath?: string
): string | undefined {
  return (
    readSavedProviderApiKey(provider, filePath) ??
    readEnvProviderApiKey(provider)
  )
}

/**
 * Resolves the active key.
 *
 * @throws {@link ProviderApiKeyMissingError} When none is configured.
 */
export function requireProviderApiKey(provider: MediaProviderId): string {
  const key = resolveProviderApiKey(provider)
  if (!key) throw new ProviderApiKeyMissingError(provider)
  return key
}

function buildProviderKeyStatus(
  provider: MediaProviderId,
  stored: StoredCredentialsFile
): ProviderKeyStatus {
  const uiKey = normalizeProviderApiKey(
    stored[MEDIA_PROVIDERS[provider].storedKeyField]
  )
  const envKey = readEnvProviderApiKey(provider)
  const activeKey = uiKey ?? envKey

  return {
    available: Boolean(activeKey),
    hasEnvKey: Boolean(envKey),
    hasUiKey: Boolean(uiKey),
    ...(activeKey ? { maskedKey: maskProviderApiKey(activeKey) } : {}),
    source: uiKey ? "ui" : envKey ? "env" : "none",
  }
}

export function getProviderKeyStatus(
  provider: MediaProviderId,
  filePath?: string
): ProviderKeyStatus {
  const stored = readCredentialsObjectSync(resolveCredentialsFilePath(filePath))
  return buildProviderKeyStatus(provider, stored)
}

/** Safe status for every provider, for the top-bar switch (reads credentials once). */
export function getAllProviderKeyStatuses(
  filePath?: string
): Record<MediaProviderId, ProviderKeyStatus> {
  const stored = readCredentialsObjectSync(resolveCredentialsFilePath(filePath))
  return Object.fromEntries(
    MEDIA_PROVIDER_IDS.map((id) => [id, buildProviderKeyStatus(id, stored)])
  ) as Record<MediaProviderId, ProviderKeyStatus>
}

/** Persists a UI-entered key to the local `0600` credentials file. */
export async function saveProviderApiKey(
  provider: MediaProviderId,
  rawKey: string,
  filePath?: string
): Promise<ProviderKeyStatus> {
  const normalized = normalizeProviderApiKey(rawKey)
  if (!normalized) {
    throw new Error(
      `${MEDIA_PROVIDERS[provider].label} ${MEDIA_PROVIDERS[provider].keyLabel} must not be empty or contain spaces.`
    )
  }

  const resolvedPath = resolveCredentialsFilePath(filePath)
  const existing = readCredentialsObjectSync(resolvedPath)
  await writeCredentialsObjectAtomic(resolvedPath, {
    ...existing,
    [MEDIA_PROVIDERS[provider].storedKeyField]: normalized,
  })

  return getProviderKeyStatus(provider, resolvedPath)
}

/** Removes any UI-saved key, falling back to the environment when present. */
export async function clearSavedProviderApiKey(
  provider: MediaProviderId,
  filePath?: string
): Promise<ProviderKeyStatus> {
  const resolvedPath = resolveCredentialsFilePath(filePath)
  const existing = readCredentialsObjectSync(resolvedPath)
  const field = MEDIA_PROVIDERS[provider].storedKeyField

  if (field in existing) {
    const remaining: StoredCredentialsFile = { ...existing }
    delete remaining[field]

    if (Object.keys(remaining).length === 0) {
      await unlink(resolvedPath).catch((error: NodeJS.ErrnoException) => {
        if (error?.code !== "ENOENT") throw error
      })
    } else {
      await writeCredentialsObjectAtomic(resolvedPath, remaining)
    }
  }

  return getProviderKeyStatus(provider, resolvedPath)
}
