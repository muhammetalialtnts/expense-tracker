import {
  getCurrencyName,
  getCurrencyOptions,
  isSupportedCurrency,
  SUPPORTED_CURRENCIES,
} from './currencies'

describe('SUPPORTED_CURRENCIES', () => {
  it('lists 30 unique, sorted codes', () => {
    expect(SUPPORTED_CURRENCIES).toHaveLength(30)
    expect(new Set(SUPPORTED_CURRENCIES).size).toBe(SUPPORTED_CURRENCIES.length)
    expect([...SUPPORTED_CURRENCIES].sort()).toEqual([...SUPPORTED_CURRENCIES])
  })

  it.each(SUPPORTED_CURRENCIES)('%s is a currency Intl can format and name', (code) => {
    const format = new Intl.NumberFormat('en', { style: 'currency', currency: code })

    expect(format.resolvedOptions().currency).toBe(code)
    expect(getCurrencyName(code)).not.toBe(code)
  })
})

describe('isSupportedCurrency', () => {
  it.each([
    ['EUR', true],
    ['TRY', true],
    ['eur', false],
    ['XXX', false],
    ['', false],
  ])('%s → %s', (code, expected) => {
    expect(isSupportedCurrency(code)).toBe(expected)
  })
})

describe('getCurrencyOptions', () => {
  it('labels each code with its name', () => {
    expect(getCurrencyOptions()).toContainEqual({ value: 'TRY', label: 'TRY — Turkish Lira' })
  })
})
