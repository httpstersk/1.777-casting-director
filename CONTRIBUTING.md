# Contributing to 1.777 Casting Director

Thanks for taking an interest in this project. Bug reports, UX polish, prompt and skill improvements, and pull requests are all welcome.

## Local setup

1. Make sure you have [Bun](https://bun.sh) 1.2+ (or Node.js 20.9+) installed.
2. Fork and clone the repository:
   ```bash
   git clone https://github.com/httpstersk/1.777-casting-director.git
   cd 1.777-casting-director
   bun install
   ```
3. Copy `.env.example` to `.env.local` and fill in your `OPENAI_API_KEY` and `FAL_API_KEY`.
4. Start the development server:
   ```bash
   bun dev
   ```

## Before opening a pull request

Run the checks below and make sure they pass cleanly:

```bash
bun run check   # TypeScript typecheck
bun run lint    # ESLint (aim for 0 warnings and 0 errors)
bun run build   # Full Next.js production build
bun run format  # Prettier formatting (if you edited TypeScript/TSX files)
```

## Project conventions

- **State machines first.** Run statuses, generated asset statuses, 3D previz state, director proposals, tile view state, and pipeline step state each live in a dedicated pure module. Read [docs/state-machines.md](./docs/state-machines.md) before changing any status or transition, and avoid hardcoding status literals inside React components or hooks when a selector already exists.
- **Backward-compatible saved threads.** Threads live in the user's browser IndexedDB (`schemaVersion: 2`). Do not rename or make existing fields required without updating migration logic in `lib/storage/migrate-thread.ts`.
- **Visual language.** The studio uses a strict tonal surface system (no borders, dividers, or shadows, single 12px Geist type scale, Phosphor light icons imported via semantic aliases from `lib/icons.ts`, and light/dark parity). Read the header comment in `app/globals.css` before adding new UI elements.
- **Agent skills.** Prompting rules for the AI agents live in `.skills/*/SKILL.md` and are loaded at runtime into an in-memory sandbox. Keep changes focused and test them against a real run when possible.
- **Next.js 16.** This repo runs Next.js 16 with React 19 and the React Compiler enabled. Check `node_modules/next/dist/docs/` if you are unsure about an API or convention.

## Pull request checklist

- Keep PRs focused on a single bug fix or feature.
- Explain the "why" in the PR description, and include before/after screenshots or short clips for UI changes.
- Do not commit `.env.local`, generated media under `public/generated/`, or API keys.
