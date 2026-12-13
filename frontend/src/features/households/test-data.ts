import type { Household, HouseholdDetail, Member } from './api'
import type { Balances, Settlement, SharedExpense } from './ledger-api'

/** Shared fixtures for the household tests. */
export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

export const HOUSEHOLD_ID = id(900)
export const ME_ID = id(1)
export const AYSE_ID = id(2)
export const BORA_ID = id(3)
export const LEFT_ID = id(4)

export function makeMember(
  memberId: string,
  name: string,
  overrides: Partial<Member> = {},
): Member {
  return {
    id: memberId,
    display_name: name,
    is_active: true,
    is_me: false,
    joined_at: '2026-01-01T00:00:00Z',
    left_at: null,
    ...overrides,
  }
}

export const me = makeMember(ME_ID, 'Ada Lovelace', { is_me: true })
export const ayse = makeMember(AYSE_ID, 'Ayşe')
export const bora = makeMember(BORA_ID, 'Bora')
export const leftMember = makeMember(LEFT_ID, 'Cem', {
  is_active: false,
  left_at: '2026-02-01T00:00:00Z',
})

export function makeHousehold(overrides: Partial<Household> = {}): Household {
  return {
    id: HOUSEHOLD_ID,
    name: 'Our flat',
    my_member_id: ME_ID,
    member_count: 3,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

export function makeDetail(overrides: Partial<HouseholdDetail> = {}): HouseholdDetail {
  return { ...makeHousehold(), members: [me, ayse, bora], ...overrides }
}

export function makeBalances(suggestions: Balances['suggestions'] = []): Balances {
  return {
    balances: suggestions.map((s) => ({
      member_id: s.from_member_id,
      currency: s.currency,
      amount_minor: -s.amount_minor,
    })),
    suggestions,
  }
}

export function makeSharedExpense(
  n: number,
  overrides: Partial<SharedExpense> = {},
): SharedExpense {
  return {
    id: id(700 + n),
    household_id: HOUSEHOLD_ID,
    description: 'Groceries',
    amount_minor: 3000,
    currency: 'EUR',
    occurred_on: '2026-03-02',
    payer_member_id: AYSE_ID,
    split_mode: 'equal',
    shares: [
      { member_id: ME_ID, amount_minor: 1000 },
      { member_id: AYSE_ID, amount_minor: 1000 },
      { member_id: BORA_ID, amount_minor: 1000 },
    ],
    created_at: '2026-03-02T10:00:00Z',
    updated_at: '2026-03-02T10:00:00Z',
    ...overrides,
  }
}

export function makeSettlement(n: number, overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: id(800 + n),
    household_id: HOUSEHOLD_ID,
    from_member_id: ME_ID,
    to_member_id: AYSE_ID,
    amount_minor: 2500,
    currency: 'EUR',
    occurred_on: '2026-03-05',
    recorded_by_member_id: ME_ID,
    is_in_my_account: true,
    can_add_to_account: false,
    created_at: '2026-03-05T10:00:00Z',
    ...overrides,
  }
}

export function pageOf(data: readonly unknown[], total = data.length) {
  return { data, meta: { page: 1, page_size: 20, total } }
}
