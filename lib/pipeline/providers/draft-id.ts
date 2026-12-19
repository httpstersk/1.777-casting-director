import {
  DEFAULT_MEDIA_PROVIDER,
  type MediaProviderId,
  REMOTE_PROVIDER_IDS,
} from "./provider-ids"

/**
 * Drafts made on fal keep their bare id. Drafts made on another provider carry
 * a `<provider>:` prefix, so saved threads, the state machines, and the upscale
 * routes need no extra field and every older draft still means fal.
 */
const PREFIX = new RegExp(`^(${REMOTE_PROVIDER_IDS.join("|")}):`)

export function encodeDraftId(provider: MediaProviderId, id: string): string {
  return provider === DEFAULT_MEDIA_PROVIDER ? id : `${provider}:${id}`
}

export function parseDraftId(draftId: string): {
  id: string
  provider: MediaProviderId
} {
  const match = PREFIX.exec(draftId)
  return match
    ? { id: draftId.slice(match[0].length), provider: match[1] as MediaProviderId }
    : { id: draftId, provider: DEFAULT_MEDIA_PROVIDER }
}
