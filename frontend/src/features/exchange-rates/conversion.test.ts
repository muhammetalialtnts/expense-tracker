import type { Account } from '@/features/accounts/api'

import { cannotShowTotal, mergeConversions } from './conversion'
import { hasOtherCurrency } from './currency-view'

describe('cannotShowTotal', () => {
  it.each([
    ['not converted', null, true, false],
    ['everything converted', { rate_date: '2026-03-02', missing_currencies: [] }, true, false],
    [
      'some currencies left out, the rest counted',
      { rate_date: '2026-03-02', missing_currencies: ['JPY'] },
      true,
      false,
    ],
    ['everything left out', { rate_date: '2026-03-02', missing_currencies: ['JPY'] }, false, true],
    ['no rates at all', { rate_date: null, missing_currencies: ['USD'] }, true, true],
    ['no rates but nothing needed one', { rate_date: null, missing_currencies: [] }, true, false],
  ])('%s', (_name, conversion, hasAmounts, expected) => {
    expect(cannotShowTotal(conversion, hasAmounts)).toBe(expected)
  })
})

describe('mergeConversions', () => {
  it('keeps the newest rate day and names every left-out currency once', () => {
    expect(
      mergeConversions([
        { rate_date: '2026-03-02', missing_currencies: ['JPY'] },
        { rate_date: '2026-03-05', missing_currencies: ['AED', 'JPY'] },
        { rate_date: null, missing_currencies: [] },
        undefined,
      ]),
    ).toEqual({ rate_date: '2026-03-05', missing_currencies: ['AED', 'JPY'] })
  })

  it('is null when nothing was converted', () => {
    expect(mergeConversions([null, undefined])).toBeNull()
  })
})

describe('hasOtherCurrency', () => {
  const account = (currency: string) => ({ currency }) as Account

  it('is false when every account, archived ones included, is in the default currency', () => {
    expect(hasOtherCurrency([account('EUR'), account('EUR')], 'EUR')).toBe(false)
    expect(hasOtherCurrency([], 'EUR')).toBe(false)
  })

  it('is true as soon as one account is in another currency', () => {
    expect(hasOtherCurrency([account('EUR'), account('USD')], 'EUR')).toBe(true)
  })
})
