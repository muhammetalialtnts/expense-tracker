import type { Goal } from './api'
import { goalFormSchema, toGoalCreate, toGoalFormValues, toGoalUpdate } from './goal-form'

const goal: Goal = {
  id: '00000000-0000-4000-8000-000000000100',
  name: 'Holiday',
  target_amount_minor: 150_000,
  currency: 'EUR',
  target_date: '2027-06-01',
  saved_minor: 0,
  remaining_minor: 150_000,
  is_reached: false,
  percent_saved: 0,
  monthly_plan: 'save_monthly',
  monthly_amount_minor: 10_000,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

const valid = { name: 'Car', amount: '2500.50', currency: 'EUR', target_date: '' }

describe('goalFormSchema', () => {
  it('accepts a goal with and without a date', () => {
    expect(goalFormSchema.safeParse(valid).success).toBe(true)
    expect(goalFormSchema.safeParse({ ...valid, target_date: '2027-01-31' }).success).toBe(true)
  })

  it.each([
    ['an empty name', { name: '  ' }, 'name'],
    ['a name that is too long', { name: 'x'.repeat(101) }, 'name'],
    ['a zero amount', { amount: '0' }, 'amount'],
    ['a negative amount', { amount: '-5' }, 'amount'],
    ['too many decimals', { amount: '10.005' }, 'amount'],
    ['text instead of an amount', { amount: 'lots' }, 'amount'],
    ['an unsupported currency', { currency: 'ZZZ' }, 'currency'],
    ['an impossible date', { target_date: '2027-02-30' }, 'target_date'],
  ])('rejects %s', (_label, overrides, field) => {
    const result = goalFormSchema.safeParse({ ...valid, ...overrides })

    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path[0])).toContain(field)
  })
})

describe('toGoalFormValues', () => {
  it('starts empty, in the default currency', () => {
    expect(toGoalFormValues(null, 'TRY')).toEqual({
      name: '',
      amount: '',
      currency: 'TRY',
      target_date: '',
    })
  })

  it('shows an existing goal as typed text', () => {
    expect(toGoalFormValues(goal, 'TRY')).toEqual({
      name: 'Holiday',
      amount: '1500.00',
      currency: 'EUR',
      target_date: '2027-06-01',
    })
  })
})

describe('toGoalCreate', () => {
  it('sends integer minor units and null for no date', () => {
    expect(toGoalCreate({ ...valid, name: ' Car ' })).toEqual({
      name: 'Car',
      target_amount_minor: 250_050,
      currency: 'EUR',
      target_date: null,
    })
  })
})

describe('toGoalUpdate', () => {
  it('sends nothing when nothing changed', () => {
    expect(toGoalUpdate(toGoalFormValues(goal, 'EUR'), goal)).toEqual({})
  })

  it('sends only what changed, and never the currency', () => {
    const values = {
      ...toGoalFormValues(goal, 'EUR'),
      name: 'Trip',
      amount: '2000',
      currency: 'USD',
    }

    expect(toGoalUpdate(values, goal)).toEqual({ name: 'Trip', target_amount_minor: 200_000 })
  })

  it('sends null to remove the date', () => {
    const values = { ...toGoalFormValues(goal, 'EUR'), target_date: '' }

    expect(toGoalUpdate(values, goal)).toEqual({ target_date: null })
  })
})
