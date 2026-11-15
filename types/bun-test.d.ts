/**
 * Minimal typing for the `bun:test` functions the unit tests use. The full
 * `bun-types` package replaces the global `fetch` type and breaks the app's
 * own typecheck, so it is deliberately not installed.
 */
declare module "bun:test" {
  export function describe(name: string, body: () => void): void
  export function test(name: string, body: () => void | Promise<void>): void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export function expect(value: unknown): any
}
