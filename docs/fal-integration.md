# fal.ai integration

Every image, 3D mesh, and video generated in 1.777 Casting Director runs on [fal.ai](https://fal.ai). A single end-to-end thread chains four fal model families across image editing, image-to-3D meshing, reference-to-video with audio binding, and draft-to-1080p completion.

## Pipeline flow

```mermaid
flowchart LR
  S01["01 Reference + Wardrobe"] --> S02["02 Casting<br/>Nano Banana 3 / Seedream 5.5 / GPT Image 2.6"]
  S02 --> S03["03 Character Sheets<br/>Nano Banana 3 / Seedream 5.5 / GPT Image 2.6"]
  S03 --> S06["06 Previz Meshes (opt)<br/>Hunyuan3D v3 → GLB"]
  S03 --> S07["07 Multi-Cam Bursts<br/>Seedance 2.5 Ref-to-Video"]
  S06 -. "Blocking frame" .-> S07
  S07 --> S10A["10 Director Drafts (480p)<br/>Seedance 2.5 + Voices"]
  S10A -- "draft_id" --> S10B["10 Director Final (1080p)<br/>Seedance 2.5 draft/complete"]
```

## Endpoints and parameters

| Stage | Modality | fal.ai endpoint | Transport | Key parameters |
| :--- | :--- | :--- | :--- | :--- |
| `02` Casting portraits (10×) | Multi-image edit | [`google/nano-banana-3/edit`](https://fal.ai/models/google/nano-banana-3/edit) (default), [`bytedance/seedream/v5.5/edit`](https://fal.ai/models/bytedance/seedream/v5.5/edit), or [`openai/gpt-image-2.6/sunburst/edit`](https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit) | `@ai-sdk/fal` (`generateImage`) | `3:4` at `2K` (`1536×2048` on pixel-sized models), up to 10 concurrent jobs, selfie + up to 3 wardrobe images (`useMultipleImages: true`) |
| `03` Character sheets | Multi-image edit | [`google/nano-banana-3/edit`](https://fal.ai/models/google/nano-banana-3/edit) (default), [`bytedance/seedream/v5.5/edit`](https://fal.ai/models/bytedance/seedream/v5.5/edit), or [`openai/gpt-image-2.6/sunburst/edit`](https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit) | `@ai-sdk/fal` (`generateImage`) | `16:9` at `2K` (`2048×1152` on pixel-sized models) three-panel turnaround, optional scene lighting reference |
| `06` 3D previz meshes (opt) | Image-to-3D (GLB) | [`fal-ai/hunyuan3d-v3/image-to-3d`](https://fal.ai/models/fal-ai/hunyuan3d-v3/image-to-3d) | Direct `queue.fal.run` | `generate_type: "LowPoly"`, `face_count: 40000`, `enable_pbr: false`; character sheets first get a `1:1` `1K` (`1024×1024`) full-body front render |
| `07` Multi-camera bursts (up to 6×) | Reference-to-video + optional draft completion | [`bytedance/seedance-2.5/us/reference-to-video`](https://fal.ai/models/bytedance/seedance-2.5/us/reference-to-video) → `bytedance/seedance-2.5/reference-to-video` → `bytedance/seedance-2.0/fast/reference-to-video` (+ `draft/complete` for `480p` drafts) | `@ai-sdk/fal` (`experimental_generateVideo`) + direct `queue.fal.run` | `5s`, `16:9`, selectable `480p` (`draft: true`, upscalable to `1080p` via `draft/complete`) / `720p` / `1080p` / `4k`, concurrency 3, ordered `image_urls` (`@Image 1` scene still + sheets + props + previz frame) |
| `10` Directed drafts (V1 + V2) | Reference-to-video + audio | [`bytedance/seedance-2.5/us/reference-to-video`](https://fal.ai/models/bytedance/seedance-2.5/us/reference-to-video) → `bytedance/seedance-2.5/reference-to-video` | `@ai-sdk/fal` (`experimental_generateVideo`) | `15s` / `20s` / `30s`, `16:9`, `480p` draft mode (`draft: true`), concurrency 2, optional `audio_urls` (up to 10 voice clips within the 30s combined audio budget) |
| `10` Draft upscale (1080p) | Draft completion | `bytedance/seedance-2.5/us/draft/complete` / `bytedance/seedance-2.5/draft/complete` | Direct `queue.fal.run` | `{ draft_id, resolution: "1080p" }` paired to the exact region endpoint that created the draft |

## Typical compute profile per film run

One complete thread from casting through 1080p delivery dispatches:

- **10** `1536×2048` casting portraits (`Step 02`)
- **1–6** `2048×1152` three-panel character sheets (`Step 03`)
- **0–6+** `1024×1024` front renders + `40k`-triangle GLB meshes when high-fidelity 3D previz is enabled (`Step 06`)
- **1–6** `5s` coverage clips at `480p Draft`, `720p`, `1080p`, or `4K` (`Step 07`)
- **2** `15–30s` `480p` directed drafts (`V1` continuous shot and `V2` multi-shot cut) plus iterative revision takes from Director chat (`Step 10`)
- **1–2+** `1080p` draft completions via `draft/complete` (`Step 10`)

## Engineering details

A few production details in `lib/pipeline/` keep the `@ai-sdk/fal` and `queue.fal.run` integration reliable:

- **Partner queue route rewriting (`lib/pipeline/fal-client.ts`)**: `@ai-sdk/fal`'s `FalVideoModel` prefixes queue submission URLs with `/fal-ai/`, whereas partner endpoints such as `bytedance/seedance-2.5/us/reference-to-video` mount directly at `https://queue.fal.run/bytedance/...`. `falQueueAwareFetch` rewrites misrouted `/fal-ai/bytedance/...` queue URLs before dispatch.
- **FastAPI error normalization (`lib/pipeline/fal-client.ts`)**: `queue.fal.run` returns FastAPI `{ detail: ... }` payloads on validation and worker errors, while `FalVideoModel` expects `{ error: { code, message } }`. Non-OK queue responses are normalized (leaving the `"Request is still in progress"` polling sentinel untouched) so actionable fal messages reach the UI.
- **Draft ID capture & region-paired completion (`lib/pipeline/fal-client.ts`, `lib/pipeline/draft-completion.ts`)**: Because `FalVideoModel`'s response schema omits `draft_id`, `createRecordingFalClient` clones the completed queue JSON response to capture `draft_id` alongside the endpoint that produced it. `completeDirectorDraft` then submits `{ draft_id, resolution: "1080p" }` directly to the matching region's `draft/complete` queue endpoint.
- **Direct queue polling with origin pinning (`lib/pipeline/draft-completion.ts`, `lib/pipeline/previz-models.ts`)**: Both `draft/complete` and `hunyuan3d-v3/image-to-3d` validate that returned `status_url` and `response_url` origins match `https://queue.fal.run` before sending the `Authorization: Key ...` header, and verify downloaded GLB headers (`glTF` magic bytes) and remote media hostnames (`fal.ai`, `fal.media`) against a hard `150 MiB` cap.
- **Request audit trail (`lib/pipeline/media-storage.ts`)**: Every generated image, GLB, and MP4 saves its exact outbound fal request payload next to the asset under `public/generated/`, and `Prompts only` mode in Step 10 exports the exact Seedance JSON payload without spending credits.
- **Server-only key handling (`lib/pipeline/fal-credentials.ts`, `app/api/fal-key/route.ts`)**: API keys resolve in order from the UI-saved local override (`~/.config/1.777-casting-director/credentials.json` with `0600` permissions), then `FAL_API_KEY`, then `FAL_KEY`. Only masked status metadata is ever returned to the browser.
