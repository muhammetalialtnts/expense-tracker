import {
  makeSettleSchema,
  type Payment,
  toSettleFormValues,
  toSettlementCreate,
} from './settle-form'

const payment: Payment = { fromId: 'a', toId: 'b', currency: 'TRY', amountMinor: 25_000 }

describe('settle form', () => {
  it('starts with the suggested amount and today', () => {
    expect(toSettleFormValues(payment, '2026-12-11')).toEqual({
      amount: '250.00',
      occurred_on: '2026-12-11',
    })
  })

  it('turns what was typed into a settlement for the same people and currency', () => {
    expect(toSettlementCreate({ amount: '120,50', occurred_on: '2026-12-10' }, payment)).toEqual({
      from_member_id: 'a',
      to_member_id: 'b',
      amount_minor: 12_050,
      currency: 'TRY',
      occurred_on: '2026-12-10',
    })
  })

  it.each(['', '0', '-5', 'abc', '10.005'])('rejects the amount %j', (amount) => {
    const result = makeSettleSchema('TRY').safeParse({ amount, occurred_on: '2026-12-10' })

    expect(result.success).toBe(false)
  })

  it('accepts a partial payment and rejects a bad date', () => {
    const schema = makeSettleSchema('TRY')

    expect(schema.safeParse({ amount: '10', occurred_on: '2026-12-10' }).success).toBe(true)
    expect(schema.safeParse({ amount: '10', occurred_on: '' }).success).toBe(false)
  })
})
