import {
  isCapabilityAvailable,
  type ProviderCapability,
} from "./availability"
import { getActiveMediaProvider } from "./context"
import { MEDIA_PROVIDERS } from "./provider-ids"

/**
 * Throws a clear error when the active provider cannot run `capability`, so a
 * request that skipped the route check still fails before any provider call.
 */
export function assertCapability(
  capability: ProviderCapability,
  what: string
): void {
  const provider = getActiveMediaProvider()
  if (!isCapabilityAvailable(provider, capability)) {
    throw new Error(
      `${what} is not available on ${MEDIA_PROVIDERS[provider].label}.`
    )
  }
}
