import {
  clearSavedProviderApiKey,
  getProviderKeyStatus,
  maskProviderApiKey,
  normalizeProviderApiKey,
  ProviderApiKeyMissingError,
  type ProviderKeySource,
  type ProviderKeyStatus,
  readEnvProviderApiKey,
  readSavedProviderApiKey,
  resolveProviderApiKey,
  saveProviderApiKey,
} from "./providers/provider-credentials"

export { resolveCredentialsFilePath } from "./providers/provider-credentials"

/** fal-specific names for the shared provider credential store. */
export type FalKeySource = ProviderKeySource
export type FalKeyStatus = ProviderKeyStatus

/** Thrown when no fal.ai API key is configured. */
export class FalApiKeyMissingError extends ProviderApiKeyMissingError {
  constructor(message?: string) {
    super("fal", message)
    this.name = "FalApiKeyMissingError"
  }
}

export function isFalApiKeyMissingError(
  error: unknown
): error is FalApiKeyMissingError {
  return error instanceof FalApiKeyMissingError
}

export const normalizeFalApiKey = normalizeProviderApiKey
export const maskFalApiKey = maskProviderApiKey

export function readEnvFalApiKey(): string | undefined {
  return readEnvProviderApiKey("fal")
}

export function readSavedFalApiKey(filePath?: string): string | undefined {
  return readSavedProviderApiKey("fal", filePath)
}

/** Resolves the fal.ai key: UI-saved override, then `FAL_API_KEY`, then `FAL_KEY`. */
export function resolveFalApiKey(filePath?: string): string | undefined {
  return resolveProviderApiKey("fal", filePath)
}

export function getFalKeyStatus(filePath?: string): FalKeyStatus {
  return getProviderKeyStatus("fal", filePath)
}

export function saveFalApiKey(
  rawKey: string,
  filePath?: string
): Promise<FalKeyStatus> {
  return saveProviderApiKey("fal", rawKey, filePath)
}

export function clearSavedFalApiKey(filePath?: string): Promise<FalKeyStatus> {
  return clearSavedProviderApiKey("fal", filePath)
}
