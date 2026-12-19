import type { ProviderBalance } from "@/lib/pipeline/providers/balance"

function formatBalanceAmount(balance: { amount: number; currency: string }): string {
  return new Intl.NumberFormat("en-US", {
    currency: balance.currency,
    style: "currency",
  }).format(balance.amount)
}

/** The picker-row text for one provider's balance. `undefined` means it is still loading. */
export function describeProviderBalance(
  balance: ProviderBalance | undefined
): string {
  if (!balance) return "…"
  switch (balance.kind) {
    case "amount": {
      const formatted = formatBalanceAmount(balance)
      return balance.scope === "cycle" ? `${formatted} left this cycle` : formatted
    }
    case "forbidden":
      return "No billing access"
    case "unsupported":
      return "Not reported"
    case "missing-key":
      return ""
    case "error":
      return "Unavailable"
  }
}

/** Short bar text (amount only) and the tooltip explanation for the active provider. */
export function describeActiveProviderBalance(
  balance: ProviderBalance | undefined
): { text: string; title: string } {
  if (!balance) return { text: "…", title: "Checking remaining credits" }
  switch (balance.kind) {
    case "amount": {
      const formatted = formatBalanceAmount(balance)
      return {
        text: formatted,
        title:
          balance.scope === "cycle"
            ? `${formatted} left this cycle`
            : `${formatted} remaining`,
      }
    }
    case "forbidden":
      return { text: "", title: "This key cannot read billing" }
    case "unsupported":
      return { text: "", title: "Balance not reported by this provider" }
    case "missing-key":
      return { text: "", title: "No API key set" }
    case "error":
      return { text: "", title: "Balance unavailable" }
  }
}

/** True when the key works but may not read billing, so the footer can explain why. */
export function isBillingForbidden(balance: ProviderBalance | undefined): boolean {
  return balance?.kind === "forbidden"
}
