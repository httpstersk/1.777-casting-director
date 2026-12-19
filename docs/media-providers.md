# Media providers

Every image, video, voice, and 3D step runs on one provider at a time: [fal](https://fal.ai), [Replicate](https://replicate.com), or [Pika API](https://dev.pika.art). Pick it in the top bar. The choice is stored in the browser (`casting-director:media-provider`) and sent with each media request as `mediaProvider`. fal stays the default. See [fal-integration.md](./fal-integration.md) for fal endpoints and parameters.

## Availability

A model or step the active provider does not offer is disabled, never swapped for a sibling.

| Feature | fal | Replicate | Pika API |
| :--- | :---: | :---: | :---: |
| Nano Banana 3, Sunburst (image) | yes | yes | yes |
| Seedream 5.5 (image) | yes | no | yes |
| Seedance 2.6, HappyWan, Kling 4.5 (video) | yes | yes | yes |
| Muse Video 2 (video) | yes | no | yes |
| Voice design (Seed Audio 1.5) | yes | no | yes |
| Voice cleanup (Enhance) | yes | no | no |
| 3D previz meshes | yes | no | no |
| Kling draft capture and 1080p upscale | yes | no | yes |

The table lives in `lib/pipeline/providers/availability.ts`. Picker entries show the reason, and the UI follows it:

- If the stored model is missing on the active provider, the first available model is used (`effectiveImageModelAtom`, `effectiveVideoModelAtom`). Your stored choice is kept, so switching back restores it.
- Previz high fidelity is forced off without `previzMesh` (basic shapes are used).
- `Design voices` and `Enhance` are disabled without `voiceDesign` or `voiceCleanup`. Uploaded voices still work.
- API routes reject an unavailable model or capability with a 400 (`lib/api/media-provider-guard.ts`), so a stale client cannot reach the wrong provider.

## Server layout

- `lib/pipeline/providers/` holds the provider ids, availability, credentials, the Replicate and Pika clients (`replicate.ts`, `pika.ts`), per-provider request builders (`requests.ts`), and the generate helpers (`media.ts`).
- The active provider travels per request in an `AsyncLocalStorage` (`context.ts`). Routes call `guardMediaRequest(...)` and then `enter()`.
- Draft ids carry their provider: fal drafts keep the bare id, other providers use a `pika:` or `replicate:` prefix (`draft-id.ts`). Draft completion and upscale read the provider from the id, so changing the provider after drafting does not break them.
- Keys are stored per provider and sent only to that provider's API origin (`api.replicate.com`, `api.dev.pika.art`). `GET/PUT/DELETE /api/provider-keys` manage them.

## Balances

The provider picker shows each provider's remaining credits (`GET /api/provider-balances`, refreshed when the picker opens).

| Provider | Source | Notes |
| :--- | :--- | :--- |
| fal | `GET https://api.fal.ai/v1/account/billing?expand=credits` | The key needs billing read permission (fal's `BILLING`, `READONLY` or `FULL` presets). Otherwise the row shows "No billing access". |
| Pika API | `GET https://api.dev.pika.art/billing/balance` | Prepaid orgs show the balance. Invoiced orgs show the remaining limit of the current cycle. |
| Replicate | none | Replicate has no balance endpoint, so the row shows "Not reported". |

The active provider's balance also sits in the top bar next to its name. It shows only an amount; when none is available the name stands alone and the tooltip gives the reason. The number refreshes 2 seconds after a generation job finishes (one refetch per burst of jobs), when you switch provider, open the picker or change a key, and when the window regains focus after a minute. It is never polled in the background.

Each key is sent only to its own provider and only the amount is returned to the browser.

## Inputs

Replicate and Pika need hosted URLs. Data URIs over 1 MB go to Replicate `/v1/files`, and every data URI goes to Pika `/v1/media/uploads`. The hosted URL is cached per content hash for the process. Hosted inputs live on the provider's storage under its retention rules.

## Unverified

Tests use fake HTTP only. No live Replicate or Pika call was made, so these are unconfirmed against the real APIs: Replicate enum values (Kling `resolution`, `aspect_ratio` and `resolution` for Nano Banana 3 and Sunburst), Pika's Kling 480p draft semantics, and the Pika Seedream `size` and Sunburst `resolution` mappings.
