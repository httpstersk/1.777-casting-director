# Media providers

Every image, video, voice, and 3D step runs on one provider at a time: [fal](https://fal.ai), [Replicate](https://replicate.com), [Pika API](https://dev.pika.art), [Sunra](https://sunra.ai), or [Krea AI](https://www.krea.ai). Pick it in the top bar. The choice is stored in the browser (`casting-director:media-provider`) and sent with each media request as `mediaProvider`. fal stays the default. See [fal-integration.md](./fal-integration.md) for fal endpoints and parameters.

## Availability

A model or step the active provider does not offer is disabled, never swapped for a sibling.

| Feature | fal | Replicate | Pika API | Sunra | Krea AI |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Nano Banana 3, Sunburst (image) | yes | yes | yes | yes | yes |
| Seedream 5.5 (image) | yes | no | yes | yes | yes |
| Seedance 2.6, HappyWan, Kling 4.5 (video) | yes | yes | yes | yes | yes |
| Muse Video 2 (video) | yes | no | yes | yes | yes |
| Voice design (Seed Audio 1.5) | yes | no | yes | yes | yes |
| Voice cleanup (Enhance) | yes | no | no | no | no |
| 3D previz meshes | yes | no | no | no | yes |
| Kling draft capture and 1080p upscale | yes | no | yes | yes | yes |

The table lives in `lib/pipeline/providers/availability.ts`. Picker entries show the reason, and the UI follows it:

- If the stored model is missing on the active provider, the first available model is used (`effectiveImageModelAtom`, `effectiveVideoModelAtom`). Your stored choice is kept, so switching back restores it.
- Previz high fidelity is forced off without `previzMesh` (basic shapes are used).
- `Design voices` and `Enhance` are disabled without `voiceDesign` or `voiceCleanup`. Uploaded voices still work.
- API routes reject an unavailable model or capability with a 400 (`lib/api/media-provider-guard.ts`), so a stale client cannot reach the wrong provider.

## Server layout

- `lib/pipeline/providers/` holds the provider ids, availability, and credentials, one adapter per remote provider (`replicate.ts`, `pika.ts`, `sunra.ts`, `krea.ts`) behind a registry (`adapter.ts`, `registry.ts`), a shared job poller (`job.ts`), and the generate helpers (`media.ts`). fal keeps its own queue client (`@ai-sdk/fal`), so it has no adapter.
- The active provider travels per request in an `AsyncLocalStorage` (`context.ts`). Routes call `guardMediaRequest(...)` and then `enter()`.
- Draft ids carry their provider: fal drafts keep the bare id, other providers use a `replicate:`, `pika:`, `sunra:`, or `krea:` prefix (`draft-id.ts`). Draft completion and upscale read the provider from the id, so changing the provider after drafting does not break them.
- Keys are stored per provider and sent only to that provider's API origin (`api.replicate.com`, `api.dev.pika.art`, `api.sunra.ai`, `api.krea.ai`). `GET/PUT/DELETE /api/provider-keys` manage them.

## Balances

The provider picker shows each provider's remaining credits (`GET /api/provider-balances`, refreshed when the picker opens).

| Provider | Source | Notes |
| :--- | :--- | :--- |
| fal | `GET https://api.fal.ai/v1/account/billing?expand=credits` | The key needs billing read permission (fal's `BILLING`, `READONLY` or `FULL` presets). Otherwise the row shows "No billing access". |
| Pika API | `GET https://api.dev.pika.art/billing/balance` | Prepaid orgs show the balance. Invoiced orgs show the remaining limit of the current cycle. |
| Sunra | `GET https://api.sunra.ai/v1/billing` | The key needs the `billing:read` scope. Otherwise the row shows "No billing access". |
| Replicate | none | Replicate has no balance endpoint, so the row shows "Not reported". |
| Krea AI | none | Krea AI has no public balance endpoint, so the row shows "Not reported". |

The active provider's balance also sits in the top bar next to its name. It shows only an amount; when none is available the name stands alone and the tooltip gives the reason. The number refreshes 2 seconds after a generation job finishes (one refetch per burst of jobs), when you switch provider, open the picker or change a key, and when the window regains focus after a minute. It is never polled in the background.

Each key is sent only to its own provider and only the amount is returned to the browser.

## Inputs

Replicate, Pika, Sunra, and Krea need hosted URLs. Data URIs over 1 MB go to Replicate `/v1/files`; every data URI goes to Pika `/v1/media/uploads`, Sunra `/v1/storage/upload/initiate` (Sunra caps queue request bodies at 100 KiB, so nothing can stay inline), or Krea `/assets` (Krea caps media URI inputs at 1024 characters). The hosted URL is cached per content hash for the process. Hosted inputs live on the provider's storage under its retention rules.

## Unverified

Tests use fake HTTP only. No live Replicate, Pika, Sunra, or Krea AI call was made, so these are unconfirmed against the real APIs: Replicate enum values (Kling `resolution`, `aspect_ratio` and `resolution` for Nano Banana 3 and Sunburst), Pika's Kling 480p draft semantics, and the Pika Seedream `size` and Sunburst `resolution` mappings.

Every Krea AI endpoint and request/response schema was checked against `https://api.krea.ai/openapi.json` (`image/google/nano-banana-3`, `image/bytedance/seedream-5-5`, `image/openai/gpt-image-2.6-sunburst`, `video/bytedance/seedance-2-6`, `video/alibaba/happywan`, `video/meta/muse-video-2`, `video/kling/kling-4-5-preview`, `audio/bytedance/seed-audio-1.5`, and `3d/tencent/hunyuan3d-3.1-pro`), though live output CDN hostnames and Seedream 5.5 `style_images` strength behavior are unverified without a live key.

Every Sunra mapping is also unverified against the live API:

- Endpoints: `google/gemini-nano-banana-3/image-editing`, `bytedance/seedream-5.5/image-editing`, `openai/gpt-image-2.6-sunburst/image-editing`, `bytedance/seedance-2.6/reference-to-video`, `alibaba/happywan/generate`, `meta/muse-video-2/reference-to-video`, `kling/kling-v4.5/image-to-video`, `kling/kling-v4.5/draft-to-video` (draft upscale), and `bytedance/seed-audio-1.5/text-to-audio` (voice design).
- Field names: `images` for every image model (Sunburst takes `width`/`height`; Seedream takes `resolution` tiers like `1.5K`), `reference_images` / `reference_videos` / `reference_audios` with `ratio` for Seedance, `reference_*_urls` with `ratio` and `audio` for HappyWan (its `resolution` casing, e.g. `720P`, is unconfirmed), `image_url` for Kling, and `draft_task_id` for draft completion.
- Sunra says a Kling draft on its fallback route may expire after about an hour, so a late upscale can fail with a retryable error.
- Sunra's 3D GLB response field is undocumented, so previz meshes are not offered.
