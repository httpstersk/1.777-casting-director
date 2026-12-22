# 1.777 Casting Director

[![CI](https://github.com/httpstersk/1.777-casting-director/actions/workflows/ci.yml/badge.svg)](https://github.com/httpstersk/1.777-casting-director/actions/workflows/ci.yml)
[![Providers: fal · Replicate · Pika API · Sunra · Krea AI](https://img.shields.io/badge/Providers-fal%20%C2%B7%20Replicate%20%C2%B7%20Pika%20API%20%C2%B7%20Sunra%20%C2%B7%20Krea%20AI-6e40ff)](./docs/media-providers.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-neutral.svg)](./LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-149eca)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6)](https://www.typescriptlang.org)

A local-first AI filmmaking studio on an infinite canvas, with image, 3D mesh, and video generation powered by [fal.ai](https://fal.ai) (default), [Replicate](https://replicate.com), [Pika API](https://dev.pika.art), [Sunra](https://sunra.ai), or [Krea AI](https://www.krea.ai). Start with one portrait photo and a 16:9 location still, and move through casting, character turnaround sheets, optional 3D scene blocking, multi-camera burst clips, cut extraction, storyboarding, and directed 1080p video drafts.

![1.777 Casting Director canvas showing Reference, 10-portrait Casting, and Character Sheet turnaround](./docs/assets/casting-director-demo-image.jpg)

## Demo walkthrough

https://github.com/user-attachments/assets/2ee04448-97f0-41f3-a906-1eba179ed2b9

*75-second walkthrough from reference portrait through 3D previz blocking, multi-camera bursts, cut selects, auto-drafted shot list, and directed drafts — [watch MP4](https://raw.githubusercontent.com/httpstersk/1.777-casting-director/main/docs/assets/casting-director-demo-video.mp4) or [view file in repo](./docs/assets/casting-director-demo-video.mp4).*



## The 11-step pipeline

Everything lives left-to-right on a single React Flow canvas. Each step passes structured references (`@Image 1`, `@Image 2`, and so on) to the next, and you can skip steps when you already have assets or want a faster run.

```mermaid
flowchart LR
  S01["01 Reference"] --> S02["02 Props (opt)"]
  S02 --> S03["03 Casting"]
  S01 -. "Skip casting" .-> S04["04 Sheets"]
  S03 --> S04
  S04 --> S05["05 Video Sheets (opt)"]
  S05 --> S06["06 Scene"]
  S06 --> S07["07 Previz (opt)"]
  S07 --> S08["08 Bursts"]
  S08 --> S09["09 Selects"]
  S09 --> S10["10 Shot List"]
  S10 --> S11["11 Director"]
  S09 -. "Written brief" .-> S11
```

| Step | Name | Role | What it does |
| :--- | :--- | :--- | :--- |
| `01` | **Reference** | Start | Drop a reference portrait, set Vividness (`Low` to `High`), add optional wardrobe photos or era notes, toggle Facial wireframe, or skip casting entirely. |
| `02` | **Props** | Optional | Upload and name up to 6 character props (logos on clothing, specific necklaces/jewelry, or favourite signature objects) to include in Casting, Character Sheets, Previz, and Bursts. |
| `03` | **Casting** | Core | Generates 10 styled 3:4 portraits incorporating any attached character props. Click any looks you want in your cast; each selection automatically queues a turnaround sheet. |
| `04` | **Sheets** | Core | Builds 16:9 three-panel character sheets (`@Image 2+`) with attached character props baked in, or lets you upload up to 6 of your own sheets directly. Attach optional 2–30s voice clips (`MP3`, `WAV`, `M4A`) and toggle Scene lighting. |
| `05` | **Video Sheets** | Optional | Designs 3 contrasting character-first voice auditions via Seed Audio 1.5 when no voice is uploaded, then renders a 10s split-screen Character Video Sheet (talking close-up on the left + simultaneous silent full-body 360° turnaround & signature moves on the right) usable downstream in Director. |
| `06` | **Scene** | Core | Upload a 16:9 location still (`@Image 1`), add an optional dramatic brief, and pick which burst camera methods to shoot. Automatically reads the still's camera, lens, and stock look for Step 11. |
| `07` | **Previz** | Optional | Interactive Three.js 3D blocking stage laid out from your scene still, cast, and props. Orbit, move/rotate/scale objects, optionally build 3D meshes, and lock a blocking frame for Bursts. |
| `08` | **Bursts** | Auto | Shoots up to 6 five-second coverage clips (`3D Orbit`, `Camera`, `Elevation`, `Focal Length`, `Framing`, `Occlusion`) at `720p`, `1080p`, or `4K` (plus `480p` / `480p Draft` on models that support it) with synced Play all / Pause all preview. |
| `09` | **Selects** | Core | Runs ffmpeg cut detection and an editor agent on each finished burst clip. Scroll sideways and click `+` to pin up to 8 reference stills. |
| `10` | **Shot List** | Core | Auto-drafts a timed storyboard (`15s`, `20s`, or `30s`) from your pinned stills with editable action, dialogue, camera, and duration. Hand-edited shots are never overwritten on redraft. |
| `11` | **Director** | Output | Directs two videos (`V1` continuous shot and `V2` multi-shot cut — direct `1080p` on Seedance 2.6 & HappyWan, `720p` on Muse Video 2, or `480p` drafts upscalable to `1080p` on Kling 4.5), exports prompt files in `Prompts only` mode, and lets you iterate on new takes in Director chat (`⌘J`). |

## Media providers

Every media stage runs on the provider you choose in the top bar: [fal.ai](https://fal.ai) (default, via `@ai-sdk/fal` and `queue.fal.run`), [Replicate](https://replicate.com), [Pika API](https://dev.pika.art), [Sunra](https://sunra.ai), or [Krea AI](https://www.krea.ai). The table below lists the default fal endpoints, chaining five model families in a single studio workflow—from 10-way concurrent portrait casting, persona-driven Seed Audio 1.5 voice design, and 3D GLB meshing to voice- and video-sheet-bound reference-to-video and `draft_id` → `draft/complete` 1080p upscaling.

| Stage | Default provider | Model / endpoint (fal) |
| :--- | :--- | :--- |
| Casting portraits & character sheets | [fal.ai](https://fal.ai) (`@ai-sdk/fal`) | [`google/nano-banana-3/edit`](https://fal.ai/models/google/nano-banana-3/edit) (default), [`bytedance/seedream/v5.5/edit`](https://fal.ai/models/bytedance/seedream/v5.5/edit), or [`openai/gpt-image-2.6/sunburst/edit`](https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit) (toggleable in top bar) |
| Character voice design auditions (3× per character) | [fal.ai](https://fal.ai) (`queue.fal.run`) | [`bytedance/seed-audio-1.5/text-to-audio`](https://fal.ai/models/bytedance/seed-audio-1.5/text-to-audio) |
| High-fidelity 3D previz meshes | [fal.ai](https://fal.ai) (`queue.fal.run`) | [`fal-ai/hunyuan3d-v3/image-to-3d`](https://fal.ai/models/fal-ai/hunyuan3d-v3/image-to-3d) |
| Character video sheets (`10s`) & multi-camera bursts (`5s`) | [fal.ai](https://fal.ai) (`@ai-sdk/fal`) | [`bytedance/seedance-2.6/reference-to-video`](https://fal.ai/models/bytedance/seedance-2.6/reference-to-video) (plus HappyWan, Muse Video 2, and Kling 4.5 in top bar) |
| Directed videos (`15–30s`) & draft `1080p` upscale | [fal.ai](https://fal.ai) (`@ai-sdk/fal` + `queue.fal.run`) | [`bytedance/seedance-2.6/reference-to-video`](https://fal.ai/models/bytedance/seedance-2.6/reference-to-video) (direct `1080p`), plus `kling/v4.5-preview/draft-to-video` for Kling 4.5 drafts |
| Studio agents & vision analysis | OpenAI (`@ai-sdk/openai`) or local `codex app-server` | `gpt-5.6-terra` (`OPENAI_AGENT_MODEL`) or Codex subscription default (`CODEX_AGENT_MODEL`); toggleable in top bar |

Replicate, Pika API, Sunra, and Krea AI run the same steps on their own endpoints. Models or steps a provider lacks are disabled; see [docs/media-providers.md](./docs/media-providers.md). See [docs/fal-integration.md](./docs/fal-integration.md) for concurrency settings, compute profile per run, partner queue routing, `draft_id` completion pairing, and media security details.

## Highlights

- **Guided canvas for first-time and returning users.** Every step header has a contextual tips popover with a live "Right now" prompt, quiet on-canvas captions highlight your next step (toggleable anytime), and a built-in Studio Guide (`?`) welcomes first-time users or offers a quick refresher after a long break.
- **Eleven domain-specific agent skills.** Prompting, voice design, video sheet direction, and cinematography rules live as readable markdown files in [`.skills/`](./.skills) and are mounted into an in-memory `just-bash` sandbox when agents run.
- **Interactive 3D blocking.** Step 07 builds a React Three Fiber stage from your scene still with transform gizmos (`W`/`E`/`R`), snapping, undo/redo, and a fullscreen focus view (`M`).
- **Director chat with revision takes.** Attach any finished draft (`⌘J`), discuss changes with the Director agent, approve structured revision proposals, and render new take rows right beside the originals.
- **Local-first persistence.** Multi-thread history lives in browser IndexedDB (`⌘B`), generated media saves under `public/generated/`, and active media runs finish in the background even when you switch threads.
- **Dark and light studio schemes.** Press `D` to switch schemes or `Shift + P` to cycle 10 subtle canvas grid patterns.

| Contextual per-step hints | Built-in Studio Guide (`?`) |
| :---: | :---: |
| ![1.777 Casting Director canvas with per-step hints](./docs/assets/studio-canvas.png) | ![Built-in Studio Guide modal](./docs/assets/studio-guide.png) |

## Quick start

### Prerequisites

- [Bun](https://bun.sh) 1.2+ (recommended; lockfile is `bun.lock`) or Node.js 20.9+
- Either an [OpenAI API key](https://platform.openai.com/api-keys) **or** a locally installed Rust [`@openai/codex`](https://github.com/openai/codex) CLI signed into a ChatGPT/Codex subscription (`codex login`) for the studio agents
- An API key for at least one media provider: [fal.ai](https://fal.ai/dashboard/keys) (everything), [Replicate](https://replicate.com/account/api-tokens), [Pika API](https://dev.pika.art), [Sunra](https://platform.sunra.ai/dashboard/api-tokens), or [Krea AI](https://www.krea.ai/app/api/keys)

### Install and run

```bash
git clone https://github.com/httpstersk/1.777-casting-director.git
cd 1.777-casting-director
bun install
cp .env.example .env.local
```

Start the dev server:

```bash
bun dev
```

Open [http://localhost:3000](http://localhost:3000):

1. Choose a provider in the top-right bar, then click its key button to paste your key in the UI (saved server-side with `0600` permissions), or set `FAL_API_KEY`, `REPLICATE_API_TOKEN`, `PIKA_API_KEY`, `SUNRA_API_KEY`, or `KREA_API_KEY` in `.env.local`.
2. Add `OPENAI_API_KEY` to `.env.local`, or flip the top-right **OpenAI API | Codex** switch to **Codex** to use your local `codex login` session.
3. On your first visit, the Studio Guide opens automatically to walk through the 11-step flow.

## Environment variables

| Variable | Required | Description |
| :--- | :--- | :--- |
| `REPLICATE_API_TOKEN` | Only for Replicate | Replicate token for images and video. Can also be entered in the top-right key popover. |
| `PIKA_API_KEY` | Only for Pika API | Pika API key for images, video, and voice design. Can also be entered in the top-right key popover. |
| `SUNRA_API_KEY` | Only for Sunra | Sunra API key for images, video, voice design, and Kling draft upscale. Can also be entered in the top-right key popover. |
| `KREA_API_KEY` | Only for Krea AI | Krea AI API key for images, video, voice design, Kling draft upscale, and 3D previz meshes (`KREA_API_TOKEN` is also accepted). Can also be entered in the top-right key popover. |
| `FAL_API_KEY` | Unless set in UI | fal.ai key for image, 3D mesh, voice, and video generation (`FAL_KEY` is also accepted). Can also be entered or overridden from the top-right key popover while fal is selected. |
| `OPENAI_API_KEY` | Unless using `codex` | OpenAI key used by casting, wardrobe analysis, camera report, previz layout, frame selects, shot list, and director agents when the OpenAI provider is active. |
| `AGENT_PROVIDER` | No | Default studio agent backend: `openai` (default) or `codex` (local `codex app-server`). Can also be toggled live in the top-right bar (`OpenAI \| Codex`). |
| `OPENAI_AGENT_MODEL` | No | Overrides the default OpenAI model ID (`gpt-5.6-terra`) used when the OpenAI provider is active. |
| `CODEX_BIN` | No | Path to the local Rust `codex` CLI binary supporting `codex app-server` (defaults to `codex` on `PATH`). |
| `CODEX_AGENT_MODEL` | No | Overrides the model ID used by Codex subscription runs (omit to use your Codex account's default model). |
| `CODEX_REASONING_EFFORT` | No | Optional reasoning effort override (`low`, `medium`, `high`, etc.) forwarded to Codex turns. |
| `ALLOWED_HOSTS` | No | Comma-separated extra hostnames (without port) allowed to call local API routes, e.g. `studio.local` for LAN access. Loopback hosts are always allowed. |

### Optional: Local Codex subscription (`codex app-server`)

Instead of supplying `OPENAI_API_KEY`, you can run all studio LLM agents against your local ChatGPT/Codex subscription:

1. Install a Rust `@openai/codex` release that supports `codex app-server` and sign in with `codex login`.
2. Either set `AGENT_PROVIDER=codex` in `.env.local` or flip the top-right **OpenAI | Codex** switch to **Codex**.
3. When **Codex** is selected, requests fail fast if the CLI is missing, outdated, signed out, or hits subscription usage limits—it never silently falls back to `OPENAI_API_KEY`. Note that a media provider key (in the top-right key popover or the matching env var) is still required for images, 3D meshes, and videos.

## Keyboard shortcuts

| Context | Shortcut | Action |
| :--- | :--- | :--- |
| Canvas | `1`–`9`, `0`, `⇧1` | Glide camera to steps `01` through `11` |
| Canvas | `F` | Fit entire 11-step pipeline in view |
| Canvas | `D` | Toggle dark / light theme |
| Canvas | `Shift + P` | Cycle canvas background pattern |
| Panels | `⌘B` / `Ctrl+B` | Toggle Threads history sidebar |
| Panels | `⌘J` / `Ctrl+J` | Toggle Director chat sidebar |
| Panels | `⌘.` / `Ctrl+.` | Collapse or reopen both sidebars |
| Help | `?` | Open Studio guide |
| 3D Previz (`07`) | `W`, `E`, `R` | Move, Rotate, Scale tool |
| 3D Previz (`07`) | `X` / `Shift` | Toggle World/Object axes / flip snapping |
| 3D Previz (`07`) | `M` | Expand 3D viewport to fullscreen |

## Architecture and development

- **Stack**: Next.js 16 (App Router, React Compiler), React 19, TypeScript, Tailwind CSS v4, `@xyflow/react`, `@base-ui/react`, Jotai, TanStack Query, React Three Fiber, AI SDK v7, and `ffmpeg-static`.
- **State machines**: Every status in the app (agent runs, generated assets, 3D previz, director proposals, tile view states, and pipeline steps) lives in a dedicated pure module. Read [docs/state-machines.md](./docs/state-machines.md) before changing statuses or transitions.
- **Directory layout**:
  - `app/api/` — Streaming NDJSON and JSON route handlers for each pipeline stage
  - `components/canvas/` — React Flow canvas, step groups, per-step hints, 3D previz editor, and custom node tiles
  - `components/casting/` — Studio shell, IndexedDB threads sidebar, Director chat, and Studio Guide
  - `hooks/` — Pipeline mutations, queries, thread persistence, and background run orchestration
  - `lib/` — Pure state machines, canvas graph layout, agent runners, media provider clients, and storage helpers
  - `.skills/` — Markdown skill playbooks read by the studio agents at runtime

### Scripts

```bash
bun dev         # Start local dev server
bun run check   # TypeScript typecheck
bun run lint    # ESLint
bun run format  # Prettier across all TS/TSX files
bun run build   # Production Next.js build
```

## Security

This app is built to run locally on your machine (or on a private LAN via `ALLOWED_HOSTS`) with no built-in user authentication. API keys stay strictly server-side, JSON API routes enforce `Host`, `Origin`, `Sec-Fetch-Site`, and `Content-Type` checks, remote media is restricted to trusted provider domains, and all responses include CSP and framing headers. See [SECURITY.md](./SECURITY.md) for details and vulnerability reporting.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before opening a pull request.

## Sponsors

1.777 Casting Director is open source under the MIT License and actively maintained by [1.777 Studio](https://1777.studio). Sponsorships and compute grants directly fund model testing, new endpoint integrations, public showcase films, and open-source maintenance.

Interested in sponsoring? Reach out at [hello@1777.studio](mailto:hello@1777.studio).

## License

Released under the [MIT License](./LICENSE).
