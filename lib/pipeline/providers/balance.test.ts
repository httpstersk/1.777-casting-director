import { describe, expect, test } from "bun:test"

import { describeActiveProviderBalance, describeProviderBalance } from "../../provider-balance"
import {
  fetchAllProviderBalances,
  fetchProviderBalance,
  parseFalBalance,
  parsePikaBalance,
  parseSunraBalance,
} from "./balance"
import { MEDIA_PROVIDER_IDS, MEDIA_PROVIDERS } from "./provider-ids"

const realFetch = globalThis.fetch
const savedEnv = { ...process.env }

interface Call {
  headers: Record<string, string>
  url: string
}

function withFakeFetch(
  handler: (url: string) => Response,
  run: (calls: Call[]) => Promise<void>
) {
  return async () => {
    const calls: Call[] = []
    for (const id of MEDIA_PROVIDER_IDS) {
      for (const name of MEDIA_PROVIDERS[id].envVars) delete process.env[name]
    }
    process.env.CASTING_DIRECTOR_CREDENTIALS_PATH = "/nonexistent/credentials.json"
    globalThis.fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      calls.push({ headers: Object.fromEntries(new Headers(init.headers).entries()), url })
      return handler(url)
    }) as typeof fetch
    try {
      await run(calls)
    } finally {
      globalThis.fetch = realFetch
      process.env = { ...savedEnv }
    }
  }
}

describe("balance parsing", () => {
  test("fal reads credits.current_balance", () => {
    expect(parseFalBalance({ credits: { currency: "usd", current_balance: 24.5 } })).toEqual({
      amount: 24.5,
      currency: "USD",
      kind: "amount",
      scope: "balance",
    })
    expect(parseFalBalance({ username: "x" })).toEqual({ kind: "error" })
  })

  test("Pika converts micro-USD and prefers an active invoice cycle", () => {
    expect(parsePikaBalance({ balance_micro_usd: 12_500_000 })).toMatchObject({
      amount: 12.5,
      scope: "balance",
    })
    expect(
      parsePikaBalance({
        balance_micro_usd: 0,
        postpaid: { active: true, cycle: { remaining_micro_usd: 40_000_000 } },
      })
    ).toMatchObject({ amount: 40, scope: "cycle" })
    expect(
      parsePikaBalance({ balance_micro_usd: 3_000_000, postpaid: { active: false, cycle: null } })
    ).toMatchObject({ amount: 3, scope: "balance" })
    expect(parsePikaBalance("nope")).toEqual({ kind: "error" })
  })

  test("Sunra reads the decimal available_balance string", () => {
    expect(parseSunraBalance({ available_balance: "12.50000000" })).toEqual({
      amount: 12.5,
      currency: "USD",
      kind: "amount",
      scope: "balance",
    })
    expect(parseSunraBalance({ available_balance: "3.25", currency: "usd" })).toMatchObject({
      amount: 3.25,
      currency: "USD",
    })
    expect(parseSunraBalance({ available_balance: "" })).toEqual({ kind: "error" })
    expect(parseSunraBalance("nope")).toEqual({ kind: "error" })
  })
})

describe("fetching balances", () => {
  test(
    "sends each key only to its own origin and returns numbers only",
    withFakeFetch(
      (url) =>
        url.startsWith("https://api.fal.ai/")
          ? Response.json({ credits: { currency: "USD", current_balance: 9 }, username: "secret-team" })
          : url.startsWith("https://api.sunra.ai/")
            ? Response.json({ available_balance: "5.25000000" })
            : Response.json({ balance_micro_usd: 2_000_000, org_id: "org_secret" }),
      async (calls) => {
        process.env.FAL_API_KEY = "fal-key"
        process.env.PIKA_API_KEY = "pika-key"
        process.env.REPLICATE_API_TOKEN = "r8-key"
        process.env.SUNRA_API_KEY = "sunra-key"
        process.env.KREA_API_KEY = "krea-key"
        const all = await fetchAllProviderBalances()

        expect(all.fal).toMatchObject({ amount: 9, kind: "amount" })
        expect(all.pika).toMatchObject({ amount: 2, kind: "amount" })
        expect(all.sunra).toMatchObject({ amount: 5.25, kind: "amount" })
        expect(all.replicate).toEqual({ kind: "unsupported" })
        expect(all.krea).toEqual({ kind: "unsupported" })
        expect(JSON.stringify(all)).not.toContain("secret")

        expect(calls).toHaveLength(3)
        const fal = calls.find((call) => call.url.startsWith("https://api.fal.ai/"))
        const pika = calls.find((call) => call.url.startsWith("https://api.dev.pika.art/"))
        const sunra = calls.find((call) => call.url.startsWith("https://api.sunra.ai/"))
        expect(fal?.headers.authorization).toBe("Key fal-key")
        expect(fal?.headers["x-api-key"]).toBeUndefined()
        expect(pika?.headers["x-api-key"]).toBe("pika-key")
        expect(pika?.headers.authorization).toBeUndefined()
        expect(sunra?.headers.authorization).toBe("Key sunra-key")
        expect(sunra?.headers["x-api-key"]).toBeUndefined()
      }
    )
  )

  test(
    "a provider without a key makes no request",
    withFakeFetch(
      () => Response.json({}),
      async (calls) => {
        expect(await fetchProviderBalance("fal")).toEqual({ kind: "missing-key" })
        expect(await fetchProviderBalance("pika")).toEqual({ kind: "missing-key" })
        expect(await fetchProviderBalance("sunra")).toEqual({ kind: "missing-key" })
        expect(calls).toHaveLength(0)
      }
    )
  )

  test(
    "401 and 403 mean forbidden, other failures mean error",
    withFakeFetch(
      (url) =>
        url.startsWith("https://api.fal.ai/") || url.startsWith("https://api.sunra.ai/")
          ? new Response("{}", { status: 403 })
          : new Response("oops", { status: 500 }),
      async () => {
        process.env.FAL_API_KEY = "fal-key"
        process.env.PIKA_API_KEY = "pika-key"
        process.env.SUNRA_API_KEY = "sunra-key"
        expect(await fetchProviderBalance("fal")).toEqual({ kind: "forbidden" })
        expect(await fetchProviderBalance("sunra")).toEqual({ kind: "forbidden" })
        expect(await fetchProviderBalance("pika")).toEqual({ kind: "error" })
      }
    )
  )
})

describe("describeActiveProviderBalance", () => {
  test("shows only an amount in the bar and explains the rest in the tooltip", () => {
    expect(describeActiveProviderBalance(undefined)).toEqual({ text: "…", title: "Checking remaining credits" })
    expect(
      describeActiveProviderBalance({ amount: 4.934121, currency: "USD", kind: "amount", scope: "balance" })
    ).toEqual({ text: "$4.93", title: "$4.93 remaining" })
    expect(
      describeActiveProviderBalance({ amount: 40, currency: "USD", kind: "amount", scope: "cycle" })
    ).toEqual({ text: "$40.00", title: "$40.00 left this cycle" })
    for (const kind of ["forbidden", "unsupported", "missing-key", "error"] as const) {
      const result = describeActiveProviderBalance({ kind })
      expect(result.text).toBe("")
      expect(result.title.length).toBeGreaterThan(0)
    }
  })
})

describe("describeProviderBalance", () => {
  test("formats every state", () => {
    expect(describeProviderBalance(undefined)).toBe("…")
    expect(
      describeProviderBalance({ amount: 24.5, currency: "USD", kind: "amount", scope: "balance" })
    ).toBe("$24.50")
    expect(
      describeProviderBalance({ amount: 40, currency: "USD", kind: "amount", scope: "cycle" })
    ).toBe("$40.00 left this cycle")
    expect(describeProviderBalance({ kind: "forbidden" })).toBe("No billing access")
    expect(describeProviderBalance({ kind: "unsupported" })).toBe("Not reported")
    expect(describeProviderBalance({ kind: "missing-key" })).toBe("")
    expect(describeProviderBalance({ kind: "error" })).toBe("Unavailable")
  })
})
