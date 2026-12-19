import { resolveProviderApiKey } from "./provider-credentials"
import { MEDIA_PROVIDER_IDS, type MediaProviderId } from "./provider-ids"

/** Remaining spend a provider reports for the configured key. */
export type ProviderBalance =
  | {
      amount: number
      currency: string
      kind: "amount"
      /** `cycle` is the remaining limit of an invoiced org, not a prepaid balance. */
      scope: "balance" | "cycle"
    }
  | { kind: "error" }
  /** The key is valid for generation but may not read billing. */
  | { kind: "forbidden" }
  | { kind: "missing-key" }
  /** The provider offers no balance endpoint. */
  | { kind: "unsupported" }

const BALANCE_TIMEOUT_MS = 8_000
const MICRO_USD = 1_000_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

/** Reads `credits.current_balance` from fal's account billing response. */
export function parseFalBalance(body: unknown): ProviderBalance {
  const credits = isRecord(body) ? body.credits : undefined
  const amount = isRecord(credits) ? finiteNumber(credits.current_balance) : undefined
  if (amount === undefined) return { kind: "error" }
  const currency =
    isRecord(credits) && typeof credits.currency === "string" ? credits.currency : "USD"
  return { amount, currency: currency.toUpperCase(), kind: "amount", scope: "balance" }
}

/** Reads Pika's micro-USD balance, or the remaining limit of an active invoice cycle. */
export function parsePikaBalance(body: unknown): ProviderBalance {
  if (!isRecord(body)) return { kind: "error" }
  const postpaid = body.postpaid
  const cycle = isRecord(postpaid) && postpaid.active === true ? postpaid.cycle : undefined
  const remaining = isRecord(cycle) ? finiteNumber(cycle.remaining_micro_usd) : undefined
  if (remaining !== undefined) {
    return { amount: remaining / MICRO_USD, currency: "USD", kind: "amount", scope: "cycle" }
  }
  const balance = finiteNumber(body.balance_micro_usd)
  if (balance === undefined) return { kind: "error" }
  return { amount: balance / MICRO_USD, currency: "USD", kind: "amount", scope: "balance" }
}

/** Reads Sunra's `available_balance` (a decimal USD string) from `GET /v1/billing`. */
export function parseSunraBalance(body: unknown): ProviderBalance {
  const raw = isRecord(body) ? body.available_balance : undefined
  const amount = typeof raw === "string" && raw.trim() ? Number(raw) : finiteNumber(raw)
  if (amount === undefined || !Number.isFinite(amount)) return { kind: "error" }
  const currency = isRecord(body) && typeof body.currency === "string" ? body.currency : "USD"
  return { amount, currency: currency.toUpperCase(), kind: "amount", scope: "balance" }
}

/** How to read one provider's balance. Providers without an entry report "unsupported". */
interface BalanceSource {
  headers: (apiKey: string) => Record<string, string>
  parse: (body: unknown) => ProviderBalance
  url: string
}

const BALANCE_SOURCES: Partial<Record<MediaProviderId, BalanceSource>> = {
  fal: {
    headers: (key) => ({ Authorization: `Key ${key}` }),
    parse: parseFalBalance,
    url: "https://api.fal.ai/v1/account/billing?expand=credits",
  },
  pika: {
    headers: (key) => ({ "X-API-Key": key }),
    parse: parsePikaBalance,
    url: "https://api.dev.pika.art/billing/balance",
  },
  sunra: {
    headers: (key) => ({ Authorization: `Key ${key}` }),
    parse: parseSunraBalance,
    url: "https://api.sunra.ai/v1/billing",
  },
}

async function requestBalance(
  url: string,
  headers: Record<string, string>,
  parse: (body: unknown) => ProviderBalance,
  signal?: AbortSignal
): Promise<ProviderBalance> {
  try {
    const timeout = AbortSignal.timeout(BALANCE_TIMEOUT_MS)
    const response = await fetch(url, {
      cache: "no-store",
      headers,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (response.status === 401 || response.status === 403) return { kind: "forbidden" }
    if (!response.ok) return { kind: "error" }
    return parse(await response.json())
  } catch {
    return { kind: "error" }
  }
}

/**
 * Fetches the remaining credits for one provider. Each key is sent only to
 * that provider's own API origin, and only the number is returned.
 */
export async function fetchProviderBalance(
  provider: MediaProviderId,
  signal?: AbortSignal
): Promise<ProviderBalance> {
  const source = BALANCE_SOURCES[provider]
  if (!source) return { kind: "unsupported" }

  const apiKey = resolveProviderApiKey(provider)
  if (!apiKey) return { kind: "missing-key" }

  return requestBalance(source.url, source.headers(apiKey), source.parse, signal)
}

/** Balances for every provider, fetched in parallel. One failure never affects the others. */
export async function fetchAllProviderBalances(
  signal?: AbortSignal
): Promise<Record<MediaProviderId, ProviderBalance>> {
  const entries = await Promise.all(
    MEDIA_PROVIDER_IDS.map(
      async (id) => [id, await fetchProviderBalance(id, signal)] as const
    )
  )
  return Object.fromEntries(entries) as Record<MediaProviderId, ProviderBalance>
}
