import { AsyncLocalStorage } from "node:async_hooks"

import { DEFAULT_MEDIA_PROVIDER, type MediaProviderId } from "./provider-ids"

/**
 * Carries the provider chosen for one API request down to the generation
 * helpers, so the choice does not have to be threaded through every agent,
 * tool, and builder signature. Routes set it once with {@link runWithMediaProvider}.
 */
const storage = new AsyncLocalStorage<MediaProviderId>()

/** Runs `run` with `provider` as the active media provider (including streamed work started inside it). */
export function runWithMediaProvider<T>(
  provider: MediaProviderId | undefined,
  run: () => T
): T {
  return storage.run(provider ?? DEFAULT_MEDIA_PROVIDER, run)
}

/**
 * Makes `provider` active for the rest of the calling async function and
 * everything it starts. Call it directly in a route handler, not inside a
 * helper that the handler awaits.
 */
export function enterMediaProvider(provider: MediaProviderId | undefined): void {
  storage.enterWith(provider ?? DEFAULT_MEDIA_PROVIDER)
}

/** The provider for the current request, or fal when none was set. */
export function getActiveMediaProvider(): MediaProviderId {
  return storage.getStore() ?? DEFAULT_MEDIA_PROVIDER
}
