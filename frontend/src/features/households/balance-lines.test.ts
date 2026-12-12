import { buildBalanceLines } from './balance-lines'
import type { Balances } from './ledger-api'

const ME = 'me'
const AYSE = 'ayse'
const BORA = 'bora'

function payment(from: string, to: string, amountMinor: number, currency: string) {
  return { from_member_id: from, to_member_id: to, amount_minor: amountMinor, currency }
}

function balances(suggestions: Balances['suggestions'], currencies: string[] = []): Balances {
  const fromPayments = suggestions.map((s) => s.currency)
  return {
    balances: [...new Set([...currencies, ...fromPayments])].map((currency) => ({
      member_id: ME,
      currency,
      amount_minor: 0,
    })),
    suggestions,
  }
}

describe('buildBalanceLines', () => {
  it('says the person is square when nothing has happened yet', () => {
    expect(buildBalanceLines(balances([]), ME)).toEqual({
      mine: [{ kind: 'square', currency: null }],
      others: [],
    })
  })

  it('reads a payment from the person as a debt and one to them as money owed', () => {
    const result = buildBalanceLines(
      balances([payment(ME, AYSE, 25_000, 'TRY'), payment(BORA, ME, 1_200, 'EUR')]),
      ME,
    )

    expect(result.mine).toEqual([
      { kind: 'owes_you', otherId: BORA, currency: 'EUR', amountMinor: 1_200 },
      { kind: 'you_owe', otherId: AYSE, currency: 'TRY', amountMinor: 25_000 },
    ])
    expect(result.others).toEqual([])
  })

  it('keeps payments between other people apart and neutral', () => {
    const result = buildBalanceLines(balances([payment(AYSE, BORA, 500, 'EUR')]), ME)

    expect(result.mine).toEqual([{ kind: 'square', currency: 'EUR' }])
    expect(result.others).toEqual([
      { kind: 'between', fromId: AYSE, toId: BORA, currency: 'EUR', amountMinor: 500 },
    ])
  })

  it('is square in a currency without a payment for the person, even when others owe', () => {
    const result = buildBalanceLines(
      balances([payment(ME, AYSE, 100, 'EUR'), payment(AYSE, BORA, 700, 'TRY')]),
      ME,
    )

    expect(result.mine).toEqual([
      { kind: 'you_owe', otherId: AYSE, currency: 'EUR', amountMinor: 100 },
      { kind: 'square', currency: 'TRY' },
    ])
  })

  it('lists several payments of one person separately and never adds currencies', () => {
    const result = buildBalanceLines(
      balances([payment(ME, AYSE, 100, 'EUR'), payment(ME, BORA, 50, 'EUR')]),
      ME,
    )

    expect(result.mine.map((line) => line.kind)).toEqual(['you_owe', 'you_owe'])
  })
})
