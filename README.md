# 1.777 Casting Director

[![CI](https://github.com/httpstersk/1.777-casting-director/actions/workflows/ci.yml/badge.svg)](https://github.com/httpstersk/1.777-casting-director/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-neutral.svg)](./LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-149eca)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6)](https://www.typescriptlang.org)

A local-first AI filmmaking studio on an infinite canvas. Start with one portrait photo and a 16:9 location still, and move through casting, character turnaround sheets, optional 3D scene blocking, multi-camera burst clips, cut extraction, storyboarding, and directed 1080p video drafts.

![1.777 Casting Director canvas with per-step hints](./docs/assets/studio-canvas.png)

## The 10-step pipeline

Everything lives left-to-right on a single React Flow canvas. Each step passes structured references (`@Image 1`, `@Image 2`, and so on) to the next, and you can skip steps when you already have assets or want a faster run.

```mermaid
flowchart LR
  S01["01 Reference"] --> S02["02 Casting"]
  S01 -. "Skip casting" .-> S03["03 Sheets"]
  S02 --> S03
  S03 --> S04["04 Scene"]
  S04 --> S05["05 Props (opt)"]
  S05 --> S06["06 Previz (opt)"]
  S06 --> S07["07 Bursts"]
  S07 --> S08["08 Selects"]
  S08 --> S09["09 Shot List"]
  S09 --> S10["10 Director"]
  S08 -. "Written brief" .-> S10
```

| Step | Name | Role | What it does |
| :--- | :--- | :--- | :--- |
| `01` | **Reference** | Start | Drop a reference portrait, set Vividness (`Low` to `Extreme`), add optional wardrobe photos or era notes, toggle Facial wireframe, or skip casting entirely. |
| `02` | **Casting** | Core | Generates 10 styled 3:4 portraits. Click any looks you want in your cast; each selection automatically queues a turnaround sheet. |
| `03` | **Sheets** | Core | Builds 16:9 three-panel character sheets (`@Image 2+`), or lets you upload up to 6 of your own sheets directly. Attach optional 2–30s voice clips (`MP3`, `WAV`, `M4A`) and toggle Scene lighting. |
| `04` | **Scene** | Core | Upload a 16:9 location still (`@Image 1`), add an optional dramatic brief, and pick which burst camera methods to shoot. Automatically reads the still's camera, lens, and stock look for Step 10. |
| `05` | **Props** | Optional | Upload and name up to 6 prop sheets and toggle each in or out of Bursts and Previz. |
| `06` | **Previz** | Optional | Interactive Three.js 3D blocking stage laid out from your scene still, cast, and props. Orbit, move/rotate/scale objects, optionally build 3D meshes, and lock a blocking frame for Bursts. |
| `07` | **Bursts** | Auto | Shoots up to 6 five-second coverage clips (`3D Orbit`, `Camera`, `Elevation`, `Focal Length`, `Framing`, `Occlusion`) with synced Play all / Pause all preview. |
| `08` | **Selects** | Core | Runs ffmpeg cut detection and an editor agent on each finished burst clip. Scroll sideways and click `+` to pin up to 8 reference stills. |
| `09` | **Shot List** | Core | Auto-drafts a timed storyboard (`15s`, `20s`, or `30s`) from your pinned stills with editable action, dialogue, camera, and duration. Hand-edited shots are never overwritten on redraft. |
| `10` | **Director** | Output | Directs two 480p drafts (`V1` continuous shot and `V2` multi-shot cut), exports prompt files in `Prompts only` mode, upscales drafts to 1080p, and lets you iterate on new takes in Director chat (`⌘J`). |

## Highlights

- **Guided canvas for first-time and returning users.** Every step header has a contextual tips popover with a live "Right now" prompt, quiet on-canvas captions highlight your next step (toggleable anytime), and a built-in Studio Guide (`?`) welcomes first-time users or offers a quick refresher after a long break.
- **Eight domain-specific agent skills.** Prompting and cinematography rules live as readable markdown files in [`.skills/`](./.skills) and are mounted into an in-memory `just-bash` sandbox when agents run.
- **Interactive 3D blocking.** Step 06 builds a React Three Fiber stage from your scene still with transform gizmos (`W`/`E`/`R`), snapping, undo/redo, and a fullscreen focus view (`M`).
- **Director chat with revision takes.** Attach any finished draft (`⌘J`), discuss changes with the Director agent, approve structured revision proposals, and render new take rows right beside the originals.
- **Local-first persistence.** Multi-thread history lives in browser IndexedDB (`⌘B`), generated media saves under `public/generated/`, and active media runs finish in the background even when you switch threads.
- **Dark and light studio schemes.** Press `D` to switch schemes or `Shift + P` to cycle 10 subtle canvas grid patterns.

![Built-in Studio Guide modal](./docs/assets/studio-guide.png)

## Quick start

### Prerequisites

- [Bun](https://bun.sh) 1.2+ (recommended; lockfile is `bun.lock`) or Node.js 20.9+
- Either an [OpenAI API key](https://platform.openai.com/api-keys) **or** a locally installed Rust [`@openai/codex`](https://github.com/openai/codex) CLI signed into a ChatGPT/Codex subscription (`codex login`) for the studio agents
- A [fal.ai API key](https://fal.ai/dashboard/keys) for image, 3D mesh, and video generation

### Install and run

```bash
git clone https://github.com/httpstersk/1.777-casting-director.git
cd 1.777-casting-director
bun install
cp .env.example .env.local
```

Add your API keys to `.env.local`, then start the dev server:

```bash
bun dev
```

Open [http://localhost:3000](http://localhost:3000). On your first visit, the Studio Guide opens automatically to walk through the flow.

## Environment variables

| Variable | Required | Description |
| :--- | :--- | :--- |
| `OPENAI_API_KEY` | Unless using `codex` | OpenAI key used by casting, wardrobe analysis, camera report, previz layout, frame selects, shot list, and director agents when the OpenAI provider is active. |
| `FAL_API_KEY` | Yes | fal.ai key for image, 3D mesh, and video generation (`FAL_KEY` is also accepted). |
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
3. When **Codex** is selected, requests fail fast if the CLI is missing, outdated, signed out, or hits subscription usage limits—it never silently falls back to `OPENAI_API_KEY`. Note that `FAL_API_KEY` is still required for images, 3D meshes, and videos.

## Models and providers

| Stage | Provider | Model / endpoint |
| :--- | :--- | :--- |
| Studio agents & vision analysis | OpenAI (`@ai-sdk/openai`) or local `codex app-server` | `gpt-5.6-terra` (`OPENAI_AGENT_MODEL`) or Codex subscription default (`CODEX_AGENT_MODEL`); toggleable in top bar |
| Casting portraits & character sheets | fal.ai (`@ai-sdk/fal`) | `bytedance/seedream/v5.5/edit` or `openai/gpt-image-2.6/sunburst/edit` (toggleable in top bar) |
| High-fidelity 3D previz meshes | fal.ai | `fal-ai/hunyuan3d-v3/image-to-3d` |
| Multi-camera burst clips (5s) | fal.ai | `bytedance/seedance-2.5/reference-to-video` (with `seedance-2.0/fast` fallback) |
| Directed drafts (480p) & 1080p upscale | fal.ai | `bytedance/seedance-2.5/reference-to-video` + `bytedance/seedance-2.5/draft/complete` |

## Keyboard shortcuts

| Context | Shortcut | Action |
| :--- | :--- | :--- |
| Canvas | `1`–`9`, `0` | Glide camera to steps `01` through `10` |
| Canvas | `F` | Fit entire 10-step pipeline in view |
| Canvas | `D` | Toggle dark / light theme |
| Canvas | `Shift + P` | Cycle canvas background pattern |
| Panels | `⌘B` / `Ctrl+B` | Toggle Threads history sidebar |
| Panels | `⌘J` / `Ctrl+J` | Toggle Director chat sidebar |
| Panels | `⌘.` / `Ctrl+.` | Collapse or reopen both sidebars |
| Help | `?` | Open Studio guide |
| 3D Previz (`06`) | `W`, `E`, `R` | Move, Rotate, Scale tool |
| 3D Previz (`06`) | `X` / `Shift` | Toggle World/Object axes / flip snapping |
| 3D Previz (`06`) | `M` | Expand 3D viewport to fullscreen |

## Architecture and development

- **Stack**: Next.js 16 (App Router, React Compiler), React 19, TypeScript, Tailwind CSS v4, `@xyflow/react`, `@base-ui/react`, Jotai, TanStack Query, React Three Fiber, AI SDK v7, and `ffmpeg-static`.
- **State machines**: Every status in the app (agent runs, generated assets, 3D previz, director proposals, tile view states, and pipeline steps) lives in a dedicated pure module. Read [docs/state-machines.md](./docs/state-machines.md) before changing statuses or transitions.
- **Directory layout**:
  - `app/api/` — Streaming NDJSON and JSON route handlers for each pipeline stage
  - `components/canvas/` — React Flow canvas, step groups, per-step hints, 3D previz editor, and custom node tiles
  - `components/casting/` — Studio shell, IndexedDB threads sidebar, Director chat, and Studio Guide
  - `hooks/` — Pipeline mutations, queries, thread persistence, and background run orchestration
  - `lib/` — Pure state machines, canvas graph layout, agent runners, fal/media clients, and storage helpers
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

This app is built to run locally on your machine (or on a private LAN via `ALLOWED_HOSTS`) with no built-in user authentication. API keys stay strictly server-side, JSON API routes enforce `Host`, `Origin`, `Sec-Fetch-Site`, and `Content-Type` checks, remote media is restricted to trusted fal.ai domains, and all responses include CSP and framing headers. See [SECURITY.md](./SECURITY.md) for details and vulnerability reporting.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before opening a pull request.

## License

Released under the [MIT License](./LICENSE).
