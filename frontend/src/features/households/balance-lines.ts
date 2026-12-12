import type { Balances } from './ledger-api'

/** One sentence's worth of facts about who owes whom. Wording lives in the messages. */
export type BalanceLine =
  | { kind: 'you_owe'; otherId: string; currency: string; amountMinor: number }
  | { kind: 'owes_you'; otherId: string; currency: string; amountMinor: number }
  | { kind: 'between'; fromId: string; toId: string; currency: string; amountMinor: number }
  | { kind: 'square'; currency: string | null }

export interface BalanceLines {
  /** From the signed-in person's point of view, one group of lines per currency. */
  mine: BalanceLine[]
  /** Payments between other people, worded neutrally. */
  others: BalanceLine[]
}

/**
 * Turns the server's suggested payments into lines. A currency in which the person takes part
 * in no payment is "all square". Currencies are listed one by one and never added together.
 */
export function buildBalanceLines(balances: Balances, myMemberId: string): BalanceLines {
  const currencies = [
    ...new Set([
      ...balances.balances.map((entry) => entry.currency),
      ...balances.suggestions.map((suggestion) => suggestion.currency),
    ]),
  ].sort()
  if (currencies.length === 0) return { mine: [{ kind: 'square', currency: null }], others: [] }

  const mine: BalanceLine[] = []
  const others: BalanceLine[] = []
  for (const currency of currencies) {
    const payments = balances.suggestions.filter((payment) => payment.currency === currency)
    const involvingMe = payments.filter(
      (payment) => payment.from_member_id === myMemberId || payment.to_member_id === myMemberId,
    )
    if (involvingMe.length === 0) mine.push({ kind: 'square', currency })
    for (const payment of payments) {
      const amountMinor = payment.amount_minor
      if (payment.from_member_id === myMemberId) {
        mine.push({ kind: 'you_owe', otherId: payment.to_member_id, currency, amountMinor })
      } else if (payment.to_member_id === myMemberId) {
        mine.push({ kind: 'owes_you', otherId: payment.from_member_id, currency, amountMinor })
      } else {
        others.push({
          kind: 'between',
          fromId: payment.from_member_id,
          toId: payment.to_member_id,
          currency,
          amountMinor,
        })
      }
    }
  }
  return { mine, others }
}
