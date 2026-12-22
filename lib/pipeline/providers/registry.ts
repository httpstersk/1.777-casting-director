import type { MediaProviderAdapter } from "./adapter"
import { kreaAdapter } from "./krea"
import { pikaAdapter } from "./pika"
import type { RemoteProviderId } from "./provider-ids"
import { replicateAdapter } from "./replicate"
import { sunraAdapter } from "./sunra"

const ADAPTERS: Readonly<Record<RemoteProviderId, MediaProviderAdapter>> = {
  krea: kreaAdapter,
  pika: pikaAdapter,
  replicate: replicateAdapter,
  sunra: sunraAdapter,
}

/** The adapter for a remote provider. fal runs through its own queue code instead. */
export function getProviderAdapter(provider: RemoteProviderId): MediaProviderAdapter {
  return ADAPTERS[provider]
}
