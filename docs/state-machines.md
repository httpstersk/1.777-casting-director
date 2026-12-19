# State machines

Every status in this app is a small state machine. Each one lives in one pure module. Hooks run the effects (fetch, poll, abort) and ask the module for the next state. Components read the module's selectors.

Run `bun run check` (typecheck and unit tests) after any change here.

| Machine | Module | Statuses |
|---|---|---|
| Agent run (casting, bursts, director) | `lib/runs/run-machine.ts` | `waiting, directing, generating, done, error` |
| Generated asset (portrait, clip, draft, frame set) | `lib/runs/asset-machine.ts` | `generating, ready, error` |
| Previz build | `lib/previz/machine.ts` | `idle, generating, done, error` |
| Character video sheet & voice auditions | `lib/video-sheets/machine.ts` | `directing, generating, done, error` + draft upscale (`generating, ready, error`) + stale detection |
| Director proposal | `lib/director/proposal-machine.ts` | `pending, rendering, rendered, dismissed` |
| Tile view state | `lib/canvas/tile-status.ts` | `idle, directing, generating, ready, error` |
| Pipeline step (header, dock, edges) | `lib/canvas/step-status.ts` | busy, unlocked, dimmed, pill, badge |
| Restore detached work | `lib/storage/migrate-thread.ts`, `interruptPreviz`, `restoreVideoSheet`, `restoreVoiceAudition` | in-flight states with no live session job become retryable ones |

## Rules

- A status list is an `as const` array and each transition table is `satisfies Record<Status, readonly Status[]>`. Add a status and the compiler points to every table that needs it.
- A transition function takes the state and the data it needs (including `now` and any idempotency key) and returns the next state. If the move is not allowed it returns the same object, or `null` where the caller must know.
- Keep saved threads readable. No field is renamed or made required, and `schemaVersion` stays 2. A new optional field is fine.

## Thread switches

- Media runs (casting, sheets, voice auditions, video sheets, bursts, selects, director, takes, upscales, previz) survive a thread switch. Their abort controllers are scoped per thread (`useThreadedRuns` or per-`(threadId, slot)` maps), and every result routes through `writeThreadField`: the studio atoms while the thread is active, or its `threadsListAtom` record plus IndexedDB while it generates in the background.
- The cheap advisory agents (director chat reply, shot list draft, scene camera analysis) still abort on switch.
- `hasLiveThreadJobs` tells restore whether an in-flight state has a live session job behind it. After a page reload the registry is empty, so every in-flight state restores as retryable, exactly as before.
- Resetting or deleting a thread aborts its runs via `abortThreadRuns(threadId)`.

## Run

```mermaid
stateDiagram-v2
  [*] --> waiting: bursts only
  [*] --> directing
  waiting --> directing
  directing --> generating: plan
  generating --> done: done
  waiting --> error
  directing --> error
  generating --> error
```

A run that stops without `done` or `error` (the stream closed, or the page reloaded) is settled by `settleRun` and `restoreRunOutcome`: tiles still generating become retryable errors. The run is `done` if it holds any tile, otherwise `error`.

A tile retry is stamped with `startedAt`. `resolveAttempt` applies the result only if the tile is still that attempt, so a late result cannot overwrite a newer run.

## Media provider

The provider is not a status. `lib/pipeline/providers/availability.ts` is the one place that says what a provider offers, and components read it through `providerCapabilitiesAtom`, `effectiveImageModelAtom`, and `effectiveVideoModelAtom` instead of comparing provider ids. Draft ids encode their provider (`encodeDraftId`/`parseDraftId`), so no thread field changed. See [media-providers.md](./media-providers.md).

## Add a state

1. Add it to the type in `lib/pipeline/types.ts` (optional fields only if it adds data).
2. Add it to the status list and the transition table. The compiler lists what else must change.
3. Add the transition function and its test in the machine's `*.test.ts`.
4. Add its label to the view model or selector. Do not write the label inline in a component.
5. If the state can be in flight when the page closes, add its restore rule and a fixture in `lib/storage/migrate-thread.test.ts`.
