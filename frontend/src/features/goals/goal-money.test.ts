import { makeEntrySchema, toEntryCreate, toEntryFormValues } from './goal-money'

const values = { amount: '25.50', entry_date: '2026-12-11', note: '  Birthday  ' }

describe('makeEntrySchema', () => {
  const schema = makeEntrySchema('EUR')

  it('accepts a positive amount with a date', () => {
    expect(schema.safeParse(values).success).toBe(true)
  })

  it.each([
    ['zero', { amount: '0' }],
    ['a negative amount', { amount: '-5' }],
    ['too many decimals', { amount: '1.005' }],
    ['no amount', { amount: '' }],
    ['a bad date', { entry_date: '2026-13-01' }],
    ['a long note', { note: 'x'.repeat(201) }],
  ])('rejects %s', (_label, overrides) => {
    expect(schema.safeParse({ ...values, ...overrides }).success).toBe(false)
  })

  it('uses the currency’s precision', () => {
    expect(makeEntrySchema('JPY').safeParse({ ...values, amount: '10.5' }).success).toBe(false)
    expect(makeEntrySchema('JPY').safeParse({ ...values, amount: '1050' }).success).toBe(true)
  })
})

describe('toEntryFormValues', () => {
  it('starts on the given day with nothing else', () => {
    expect(toEntryFormValues('2026-12-11')).toEqual({
      amount: '',
      entry_date: '2026-12-11',
      note: '',
    })
  })
})

describe('toEntryCreate', () => {
  it('sends a positive amount when adding', () => {
    expect(toEntryCreate(values, 'EUR', 'add')).toEqual({
      amount_minor: 2550,
      entry_date: '2026-12-11',
      note: 'Birthday',
    })
  })

  it('sends a negative amount when taking out, and no note when empty', () => {
    expect(toEntryCreate({ ...values, note: ' ' }, 'EUR', 'take_out')).toEqual({
      amount_minor: -2550,
      entry_date: '2026-12-11',
      note: null,
    })
  })
})
