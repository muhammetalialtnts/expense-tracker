import type { Split } from '../split-api'
import { ayse, bora, id, leftMember, makeMember, me } from '../test-data'
import {
  chosenHouseholdId,
  DESCRIPTION_MAX_LENGTH,
  draftFromSplit,
  EMPTY_DRAFT,
  resolveSplit,
  type SplitContext,
  type SplitDraft,
} from './split-draft'

const HOUSEHOLD = id(900)

function context(overrides: Partial<SplitContext> = {}): SplitContext {
  return {
    members: [me, ayse, bora],
    existingMemberIds: new Set(),
    amountMinor: 1000,
    currency: 'EUR',
    categoryName: 'Groceries',
    householdId: HOUSEHOLD,
    ...overrides,
  }
}

const draft = (changes: Partial<SplitDraft> = {}): SplitDraft => ({
  ...EMPTY_DRAFT,
  isOn: true,
  ...changes,
})

describe('resolveSplit description', () => {
  it('follows the category name, never the payee or note', () => {
    // The payee and note are not even inputs: only the category name can be prefilled.
    const resolved = resolveSplit(draft(), context({ categoryName: 'Groceries' }))

    expect(resolved.description).toBe('Groceries')
    expect(resolved.body?.description).toBe('Groceries')
  })

  it('keeps what the person typed, even after the category changes', () => {
    const resolved = resolveSplit(
      draft({ description: 'Weekly shop' }),
      context({ categoryName: 'Dining' }),
    )

    expect(resolved.description).toBe('Weekly shop')
  })

  it('cuts a long category name to the server limit', () => {
    const resolved = resolveSplit(draft(), context({ categoryName: 'x'.repeat(150) }))

    expect(resolved.description).toHaveLength(DESCRIPTION_MAX_LENGTH)
  })

  it('asks for a description when there is no category yet', () => {
    const resolved = resolveSplit(draft(), context({ categoryName: '' }))

    expect(resolved.problems).toContain('no_description')
    expect(resolved.body).toBeNull()
  })
})

describe('resolveSplit equal', () => {
  it('shares with every active member by default and previews the leftover exactly', () => {
    const resolved = resolveSplit(draft(), context({ amountMinor: 1000 }))

    expect(resolved.selectedIds).toEqual([me.id, ayse.id, bora.id])
    // 1000 / 3: the extra minor unit goes to the smallest id, which is the first member here.
    expect(resolved.equalShares.map((share) => share.amountMinor)).toEqual([334, 333, 333])
    expect(resolved.body).toEqual({
      household_id: HOUSEHOLD,
      description: 'Groceries',
      split_mode: 'equal',
      member_ids: [me.id, ayse.id, bora.id],
    })
  })

  it('gives the leftover to the smallest id whatever the order of the people', () => {
    const resolved = resolveSplit(
      draft(),
      context({ members: [bora, ayse, me], amountMinor: 1000 }),
    )

    expect(resolved.equalShares).toEqual([
      { memberId: bora.id, amountMinor: 333 },
      { memberId: ayse.id, amountMinor: 333 },
      { memberId: me.id, amountMinor: 334 },
    ])
  })

  it('leaves out people who were unticked', () => {
    const resolved = resolveSplit(draft({ includedIds: [me.id, bora.id] }), context())

    expect(resolved.selectedIds).toEqual([me.id, bora.id])
    expect(resolved.equalShares).toHaveLength(2)
  })

  it('needs at least one person and an amount', () => {
    const nobody = resolveSplit(draft({ includedIds: [] }), context())
    const noAmount = resolveSplit(draft(), context({ amountMinor: null }))

    expect(nobody.problems).toContain('no_people')
    expect(noAmount.problems).toContain('no_amount')
    expect(noAmount.equalShares).toEqual([])
    expect(noAmount.body).toBeNull()
  })

  it('does not offer people who left, unless they are already in the split', () => {
    const fresh = resolveSplit(draft(), context({ members: [me, ayse, leftMember] }))
    const existing = resolveSplit(
      draft({ includedIds: [me.id, leftMember.id] }),
      context({ members: [me, ayse, leftMember], existingMemberIds: new Set([leftMember.id]) }),
    )

    expect(fresh.candidates.map((member) => member.id)).toEqual([me.id, ayse.id])
    expect(existing.candidates.map((member) => member.id)).toEqual([me.id, ayse.id, leftMember.id])
    expect(existing.selectedIds).toEqual([me.id, leftMember.id])
  })
})

describe('resolveSplit exact', () => {
  const exact = (amountInputs: Record<string, string>) => draft({ mode: 'exact', amountInputs })

  it('shows what is left to share and refuses to save until it is zero', () => {
    const partial = resolveSplit(
      exact({ [me.id]: '3.00', [ayse.id]: '2.50' }),
      context({ amountMinor: 1000 }),
    )

    expect(partial.leftToShare).toBe(450)
    expect(partial.problems).toContain('shares_do_not_add_up')
    expect(partial.body).toBeNull()
  })

  it('shows a negative amount when the shares add up to too much', () => {
    const resolved = resolveSplit(exact({ [me.id]: '12' }), context({ amountMinor: 1000 }))

    expect(resolved.leftToShare).toBe(-200)
  })

  it('builds the shares once they add up, counting a blank box as zero', () => {
    const resolved = resolveSplit(
      exact({ [me.id]: '4,00', [ayse.id]: '6' }),
      context({ amountMinor: 1000 }),
    )

    expect(resolved.leftToShare).toBe(0)
    expect(resolved.problems).toEqual([])
    expect(resolved.body).toEqual({
      household_id: HOUSEHOLD,
      description: 'Groceries',
      split_mode: 'exact',
      shares: [
        { member_id: me.id, amount_minor: 400 },
        { member_id: ayse.id, amount_minor: 600 },
        { member_id: bora.id, amount_minor: 0 },
      ],
    })
  })

  it.each(['abc', '-1', '1.005'])('rejects the amount %j', (typed) => {
    const resolved = resolveSplit(exact({ [me.id]: typed }), context())

    expect(resolved.problems).toContain('bad_share')
    expect(resolved.body).toBeNull()
  })

  it('has no left-to-share line without an amount', () => {
    expect(resolveSplit(exact({}), context({ amountMinor: null })).leftToShare).toBeNull()
  })
})

describe('draftFromSplit', () => {
  const split = {
    household_id: HOUSEHOLD,
    description: 'Rent',
    split_mode: 'exact',
    currency: 'EUR',
    shares: [
      { member_id: me.id, amount_minor: 40_000 },
      { member_id: makeMember(id(9), 'Dan').id, amount_minor: 0 },
    ],
  } as Split

  it('shows the saved split: its description, people and amounts', () => {
    expect(draftFromSplit(split)).toEqual({
      isOn: true,
      householdId: HOUSEHOLD,
      description: 'Rent',
      mode: 'exact',
      includedIds: [me.id, id(9)],
      amountInputs: { [me.id]: '400.00', [id(9)]: '0.00' },
    })
  })
})

describe('chosenHouseholdId', () => {
  it('takes the only household, else the first, unless another one was chosen', () => {
    expect(chosenHouseholdId(EMPTY_DRAFT, ['a'])).toBe('a')
    expect(chosenHouseholdId(EMPTY_DRAFT, ['a', 'b'])).toBe('a')
    expect(chosenHouseholdId({ ...EMPTY_DRAFT, householdId: 'b' }, ['a', 'b'])).toBe('b')
    expect(chosenHouseholdId({ ...EMPTY_DRAFT, householdId: 'gone' }, ['a', 'b'])).toBe('a')
    expect(chosenHouseholdId(EMPTY_DRAFT, [])).toBeNull()
  })
})
