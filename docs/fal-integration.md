# fal.ai integration

Every image, voice audition, 3D mesh, and video generated in 1.777 Casting Director runs on [fal.ai](https://fal.ai). A single end-to-end thread chains five fal model families across image editing, text-to-audio voice design, image-to-3D meshing, reference-to-video with audio and video-sheet binding, and draft-to-1080p completion.

## Pipeline flow

```mermaid
flowchart LR
  S01["01 Reference + Wardrobe"] --> S02["02 Props (opt)"]
  S02 --> S03["03 Casting<br/>Nano Banana 3 / Seedream 5.5 / GPT Image 2.6"]
  S03 --> S04["04 Character Sheets<br/>Nano Banana 3 / Seedream 5.5 / GPT Image 2.6"]
  S04 -. "opt" .-> S05A["05 Voice Design<br/>Seed Audio 1.5 (3× auditions)"]
  S05A --> S05B["05 Video Sheets (10s)<br/>Seedance 2.6 / HappyWan / Muse Video 2 / Kling 4.5"]
  S04 --> S07["07 Previz Meshes (opt)<br/>Hunyuan3D v3 → GLB"]
  S04 --> S08["08 Multi-Cam Bursts<br/>Seedance 2.6 / HappyWan / Muse Video 2 / Kling 4.5"]
  S07 -. "Blocking frame" .-> S08
  S05B -. "@Video ref" .-> S11A["11 Director Videos / Drafts<br/>Seedance 2.6 / HappyWan / Muse Video 2 / Kling 4.5"]
  S08 --> S11A
  S11A -- "draft_id" --> S11B["11 Director Final (1080p)<br/>Kling draft-to-video · legacy Seedance 2.5 draft/complete"]
```

## Endpoints and parameters

| Stage | Modality | fal.ai endpoint | Transport | Key parameters |
| :--- | :--- | :--- | :--- | :--- |
| `03` Casting portraits (10×) | Multi-image edit | [`google/nano-banana-3/edit`](https://fal.ai/models/google/nano-banana-3/edit) (default), [`bytedance/seedream/v5.5/edit`](https://fal.ai/models/bytedance/seedream/v5.5/edit), or [`openai/gpt-image-2.6/sunburst/edit`](https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit) | `@ai-sdk/fal` (`generateImage`) | `3:4` at `2K` (`1536×2048` on pixel-sized models), up to 10 concurrent jobs, selfie + up to 3 wardrobe images + up to 6 character props (`useMultipleImages: true`) |
| `04` Character sheets | Multi-image edit | [`google/nano-banana-3/edit`](https://fal.ai/models/google/nano-banana-3/edit) (default), [`bytedance/seedream/v5.5/edit`](https://fal.ai/models/bytedance/seedream/v5.5/edit), or [`openai/gpt-image-2.6/sunburst/edit`](https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit) | `@ai-sdk/fal` (`generateImage`) | `16:9` at `2K` (`2048×1152` on pixel-sized models) three-panel turnaround, optional wardrobe & character prop references, optional scene lighting reference |
| `05` Voice design (opt, 3×) | Text-to-audio | [`bytedance/seed-audio-1.5/text-to-audio`](https://fal.ai/models/bytedance/seed-audio-1.5/text-to-audio) | Direct `queue.fal.run` | `output_format: "mp3"`, `sample_rate: 44100`; omits `speed`/`pitch`/`volume` so person-behind-the-voice prompting controls delivery; 3 parallel auditions (`A`/`B`/`C`) normalized to mono MP3 |
| `05` Character video sheets (opt) | Reference-to-video + audio | Active video model (`Seedance 2.6`, `HappyWan`, `Muse Video 2`, or `Kling 4.5`) + optional draft completion | `@ai-sdk/fal` (`experimental_generateVideo`) + direct `queue.fal.run` | `10s` `16:9` split-screen (talking close-up on the left + simultaneous silent full-body 360° turnaround & signature moves on the right), default `720p` (`720p`/`1080p`/`4k` on Seedance 2.6; `480p` draft upscalable to `1080p` on Kling 4.5), bound character image sheet + voice MP3 |
| `07` 3D previz meshes (opt) | Image-to-3D (GLB) | [`fal-ai/hunyuan3d-v3/image-to-3d`](https://fal.ai/models/fal-ai/hunyuan3d-v3/image-to-3d) | Direct `queue.fal.run` | `generate_type: "LowPoly"`, `face_count: 40000`, `enable_pbr: false`; character sheets first get a `1:1` `1K` (`1024×1024`) full-body front render |
| `08` Multi-camera bursts (up to 6×) | Reference-to-video / Image-to-video + optional draft completion | [`bytedance/seedance-2.6/reference-to-video`](https://fal.ai/models/bytedance/seedance-2.6/reference-to-video) (default), [`alibaba/happy-wan/reference-to-video`](https://fal.ai/models/alibaba/happy-wan/reference-to-video), [`meta/muse-video-2/reference-to-video`](https://fal.ai/models/meta/muse-video-2/reference-to-video), or [`kling/v4.5-preview/image-to-video`](https://fal.ai/models/kling/v4.5-preview/image-to-video) | `@ai-sdk/fal` (`experimental_generateVideo`) + direct `queue.fal.run` | `5s`, model-adapted resolution (`720p`/`1080p`/`4k` on Seedance 2.6, `480p`/`720p`/`1080p` on HappyWan, `720p` on Muse Video 2, `480p` draft upscalable to `1080p` & `1080p` on Kling 4.5), concurrency 3, ordered references on Seedance/HappyWan/Muse Video 2 or `start_image_url` on Kling 4.5 |
| `11` Directed videos (V1 + V2) | Reference-to-video + audio + video refs / Image-to-video | [`bytedance/seedance-2.6/reference-to-video`](https://fal.ai/models/bytedance/seedance-2.6/reference-to-video) (default), [`alibaba/happy-wan/reference-to-video`](https://fal.ai/models/alibaba/happy-wan/reference-to-video), [`meta/muse-video-2/reference-to-video`](https://fal.ai/models/meta/muse-video-2/reference-to-video), or [`kling/v4.5-preview/image-to-video`](https://fal.ai/models/kling/v4.5-preview/image-to-video) | `@ai-sdk/fal` (`experimental_generateVideo`) + fal CDN v3 upload | `15s` / `20s` / `30s`, direct `1080p` on Seedance 2.6 & HappyWan, direct `720p` on Muse Video 2, or `480p` draft mode on Kling 4.5, concurrency 2, optional voice references (`audio_urls` / `reference_audio_urls`) and optional Character Video Sheet references on Seedance 2.6 (`video_urls`, ≤30s combined) & HappyWan (`reference_video_urls`, ≤45s combined) |
| `11` Draft upscale (1080p) | Draft completion | [`kling/v4.5-preview/draft-to-video`](https://fal.ai/models/kling/v4.5-preview/draft-to-video), plus legacy `bytedance/seedance-2.5/us/draft/complete` & `bytedance/seedance-2.5/draft/complete` | Direct `queue.fal.run` | `{ draft_id }` for Kling 4.5 or `{ draft_id, resolution: "1080p" }` for legacy Seedance 2.5 drafts (paired to the region endpoint) |

## Typical compute profile per film run

One complete thread from casting through 1080p delivery dispatches:

- **10** `1536×2048` casting portraits (`Step 03`)
- **1–6** `2048×1152` three-panel character sheets (`Step 04`)
- **0–3** Seed Audio 1.5 voice auditions + **0–1** `10s` Character Video Sheet per character when Step 05 is used (`Step 05`)
- **0–6+** `1024×1024` front renders + `40k`-triangle GLB meshes when high-fidelity 3D previz is enabled (`Step 07`)
- **1–6** `5s` coverage clips at `720p`, `1080p`, or `4K` (or `480p Draft` on draft-capable models) (`Step 08`)
- **2** `15–30s` directed videos (`1080p` direct on Seedance 2.6 & HappyWan, `720p` on Muse Video 2, or `480p` drafts on Kling 4.5: `V1` continuous shot and `V2` multi-shot cut) plus iterative revision takes from Director chat (`Step 11`)
- **0–2+** `1080p` draft completions when using a draft-mode model (`Step 11`)

## Engineering details

A few production details in `lib/pipeline/` keep the `@ai-sdk/fal` and `queue.fal.run` integration reliable:

- **Partner queue route rewriting (`lib/pipeline/fal-client.ts`)**: `@ai-sdk/fal`'s `FalVideoModel` prefixes queue submission URLs with `/fal-ai/`, whereas partner endpoints (`bytedance/...`, `alibaba/...`, `meta/...`, `kling/...`) mount directly at `https://queue.fal.run/<partner>/...`. `falQueueAwareFetch` derives partner namespaces from `VIDEO_MODEL_OPTIONS` and rewrites misrouted `/fal-ai/<partner>/...` queue URLs before dispatch.
- **FastAPI error normalization (`lib/pipeline/fal-client.ts`)**: `queue.fal.run` returns FastAPI `{ detail: ... }` payloads on validation and worker errors, while `FalVideoModel` expects `{ error: { code, message } }`. Non-OK queue responses are normalized (leaving the `"Request is still in progress"` polling sentinel untouched) so actionable fal messages reach the UI.
- **Draft ID capture & region-paired completion (`lib/pipeline/fal-client.ts`, `lib/pipeline/draft-completion.ts`)**: Because `FalVideoModel`'s response schema omits `draft_id`, `createRecordingFalClient` clones the completed queue JSON response to capture `draft_id` alongside the endpoint that produced it. `completeDirectorDraft` then submits `{ draft_id, resolution: "1080p" }` directly to the matching region's `draft/complete` queue endpoint.
- **Direct queue polling with origin pinning (`lib/pipeline/draft-completion.ts`, `lib/pipeline/previz-models.ts`, `lib/pipeline/seed-audio.ts`)**: `draft/complete`, `hunyuan3d-v3/image-to-3d`, and `bytedance/seed-audio-1.5/text-to-audio` validate that returned `status_url` and `response_url` origins match `https://queue.fal.run` before sending the `Authorization: Key ...` header, and verify downloaded GLB headers (`glTF` magic bytes) and remote media hostnames (`fal.ai`, `fal.media`) against hard byte caps.
- **fal CDN v3 video-sheet uploads (`lib/pipeline/fal-storage.ts`)**: Opted-in Step 05 Character Video Sheets are budget-trimmed via ffmpeg stream copy and uploaded to fal CDN v3 (`rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3`) only when actually rendering Director video on models supporting `video_urls` / `reference_video_urls` (skipped on `promptsOnly`, chat, and shot-list calls).
- **Request audit trail (`lib/pipeline/media-storage.ts`)**: Every generated image, audio, GLB, and MP4 saves its exact outbound fal request payload next to the asset under `public/generated/`, and `Prompts only` mode in Step 11 exports the exact model JSON payload without spending credits.
- **Server-only key handling (`lib/pipeline/fal-credentials.ts`, `app/api/provider-keys/route.ts`)**: API keys resolve in order from the UI-saved local override (`~/.config/1.777-casting-director/credentials.json` with `0600` permissions), then `FAL_API_KEY`, then `FAL_KEY`. Only masked status metadata is ever returned to the browser.
