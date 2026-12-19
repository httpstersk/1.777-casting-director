import type { ProviderBalance } from "@/lib/pipeline/providers/balance"

/** The picker-row text for one provider's balance. `undefined` means it is still loading. */
export function describeProviderBalance(
  balance: ProviderBalance | undefined
): string {
  if (!balance) return "…"
  switch (balance.kind) {
    case "amount": {
      const formatted = new Intl.NumberFormat("en-US", {
        currency: balance.currency,
        style: "currency",
      }).format(balance.amount)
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

/** True when the key works but may not read billing, so the footer can explain why. */
export function isBillingForbidden(balance: ProviderBalance | undefined): boolean {
  return balance?.kind === "forbidden"
}
