import {
  makeSettleSchema,
  type Payment,
  toSettleFormValues,
  toSettlementCreate,
} from './settle-form'

const payment: Payment = { fromId: 'a', toId: 'b', currency: 'TRY', amountMinor: 25_000 }
const chosen = { account_id: 'acc', category_id: 'cat' }

describe('settle form', () => {
  it('starts with the suggested amount and today', () => {
    expect(toSettleFormValues(payment, '2026-12-11', 'acc')).toEqual({
      account_id: 'acc',
      category_id: '',
      amount: '250.00',
      occurred_on: '2026-12-11',
    })
  })

  it('turns what was typed into a settlement for the same people and currency', () => {
    expect(
      toSettlementCreate({ ...chosen, amount: '120,50', occurred_on: '2026-12-10' }, payment),
    ).toEqual({
      account_id: 'acc',
      category_id: 'cat',
      from_member_id: 'a',
      to_member_id: 'b',
      amount_minor: 12_050,
      currency: 'TRY',
      occurred_on: '2026-12-10',
    })
  })

  it.each(['', '0', '-5', 'abc', '10.005'])('rejects the amount %j', (amount) => {
    const result = makeSettleSchema('TRY', true).safeParse({
      ...chosen,
      amount,
      occurred_on: '2026-12-10',
    })

    expect(result.success).toBe(false)
  })

  it('accepts a partial payment and rejects a bad date', () => {
    const schema = makeSettleSchema('TRY', true)

    expect(schema.safeParse({ ...chosen, amount: '10', occurred_on: '2026-12-10' }).success).toBe(
      true,
    )
    expect(schema.safeParse({ ...chosen, amount: '10', occurred_on: '' }).success).toBe(false)
  })

  it('needs an account, and a category only from the person who paid', () => {
    const values = { ...chosen, amount: '10', occurred_on: '2026-12-10' }
    const noCategory = { ...values, category_id: '' }

    expect(makeSettleSchema('TRY', true).safeParse({ ...values, account_id: '' }).success).toBe(
      false,
    )
    expect(makeSettleSchema('TRY', true).safeParse(noCategory).success).toBe(false)
    expect(makeSettleSchema('TRY', false).safeParse(noCategory).success).toBe(true)
  })
})
