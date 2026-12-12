import type { Budget } from './api'
import {
  getBudgetStatus,
  getBudgetTotal,
  getProgressValue,
  summarizeBudgets,
} from './budget-status'

function makeBudget(overrides: Partial<Budget>): Budget {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    category_id: '00000000-0000-4000-8000-000000000010',
    month: '2026-12',
    amount_minor: 10_000,
    currency: 'EUR',
    rollover: false,
    repeats: false,
    carried_over_minor: 0,
    spent_minor: 0,
    remaining_minor: 10_000,
    percent_used: 0,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

describe('getBudgetStatus', () => {
  it.each([
    [0, 10_000, 'normal'],
    [79, 2_100, 'normal'],
    [80, 2_000, 'warning'],
    [99, 100, 'warning'],
    [100, 0, 'warning'],
    // 100.4 % is rounded down to 100 by the API; the negative remainder still marks it overspent.
    [100, -40, 'danger'],
    [150, -5_000, 'danger'],
  ] as const)('%i%% used, %i left → %s', (percent, remaining, expected) => {
    expect(getBudgetStatus({ percent_used: percent, remaining_minor: remaining })).toBe(expected)
  })
})

describe('getProgressValue', () => {
  it.each([
    [0, 0],
    [42, 42],
    [100, 100],
    [250, 100],
    [-5, 0],
  ])('%i → %i', (percent, expected) => {
    expect(getProgressValue(percent)).toBe(expected)
  })
})

describe('getBudgetTotal', () => {
  it('adds the carried-over money to the amount', () => {
    expect(getBudgetTotal({ amount_minor: 10_000, carried_over_minor: 2_500 })).toBe(12_500)
  })
})

describe('summarizeBudgets', () => {
  it('totals each currency separately, including carry-over and overspending', () => {
    const summaries = summarizeBudgets([
      makeBudget({ spent_minor: 4_000, remaining_minor: 6_000 }),
      makeBudget({
        amount_minor: 5_000,
        carried_over_minor: 1_000,
        spent_minor: 7_000,
        remaining_minor: -1_000,
      }),
      makeBudget({
        currency: 'JPY',
        amount_minor: 30_000,
        spent_minor: 0,
        remaining_minor: 30_000,
      }),
    ])

    expect(summaries).toEqual([
      { currency: 'EUR', budgetedMinor: 16_000, spentMinor: 11_000, remainingMinor: 5_000 },
      { currency: 'JPY', budgetedMinor: 30_000, spentMinor: 0, remainingMinor: 30_000 },
    ])
  })

  it('is empty without budgets', () => {
    expect(summarizeBudgets([])).toEqual([])
  })
})
