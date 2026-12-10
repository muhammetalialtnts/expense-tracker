import { currencyExponent, formatMoney, minorUnitsToDecimalString, parseAmountInput } from './money'

// Intl uses narrow no-break spaces in some locales; normalise them so expectations stay readable.
function normalizeSpaces(text: string): string {
  return text.replace(/[\u00a0\u202f]/g, ' ')
}

describe('currencyExponent', () => {
  // Must match CURRENCY_EXPONENTS in backend/app/domain/money.py.
  it.each([
    ['USD', 2],
    ['EUR', 2],
    ['TRY', 2],
    ['JPY', 0],
    ['KRW', 0],
    ['VND', 0],
    ['CLP', 0],
    ['KWD', 3],
    ['BHD', 3],
    ['TND', 3],
  ])('%s has %i decimals', (currency, expected) => {
    expect(currencyExponent(currency)).toBe(expected)
  })
})

describe('minorUnitsToDecimalString', () => {
  it.each([
    [123456, 'USD', '1234.56'],
    [5, 'USD', '0.05'],
    [0, 'USD', '0.00'],
    [-1250, 'TRY', '-12.50'],
    [-5, 'EUR', '-0.05'],
    [1500, 'JPY', '1500'],
    [-1500, 'JPY', '-1500'],
    [1, 'KWD', '0.001'],
    [Number.MAX_SAFE_INTEGER, 'USD', '90071992547409.91'],
  ])('%i %s → %s', (amountMinor, currency, expected) => {
    expect(minorUnitsToDecimalString(amountMinor, currency)).toBe(expected)
  })

  it.each([12.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])('rejects %s', (value) => {
    expect(() => minorUnitsToDecimalString(value, 'USD')).toThrow(RangeError)
  })
})

describe('formatMoney', () => {
  it.each([
    [123456, 'USD', 'en-US', '$1,234.56'],
    [123456, 'TRY', 'tr-TR', '₺1.234,56'],
    [123456, 'EUR', 'de-DE', '1.234,56 €'],
    [-1250, 'USD', 'en-US', '-$12.50'],
    [1500, 'JPY', 'ja-JP', '￥1,500'],
    [1234, 'KWD', 'en-US', 'KWD 1.234'],
    [0, 'USD', 'en-US', '$0.00'],
  ])('%i %s in %s → %s', (amountMinor, currency, locale, expected) => {
    expect(normalizeSpaces(formatMoney(amountMinor, currency, { locale }))).toBe(expected)
  })

  it('does not lose precision on amounts where float division would', () => {
    // 0.1 + 0.2 style errors: 1005 / 100 = 10.049999… in binary floating point.
    expect(formatMoney(1005, 'USD', { locale: 'en-US' })).toBe('$10.05')
    expect(formatMoney(Number.MAX_SAFE_INTEGER, 'USD', { locale: 'en-US' })).toBe(
      '$90,071,992,547,409.91',
    )
  })

  it('can always show the sign, e.g. for income', () => {
    expect(formatMoney(2500, 'USD', { locale: 'en-US', signDisplay: 'always' })).toBe('+$25.00')
  })

  it('can use compact notation, e.g. for chart axes', () => {
    expect(formatMoney(123456, 'USD', { locale: 'en-US', notation: 'compact' })).toBe('$1.2K')
    expect(formatMoney(250000000, 'USD', { locale: 'en-US', notation: 'compact' })).toBe('$2.5M')
  })

  it('rejects unknown currency codes', () => {
    expect(() => formatMoney(100, 'NOPE', { locale: 'en-US' })).toThrow(RangeError)
  })
})

describe('parseAmountInput', () => {
  it.each([
    ['12.34', 'USD', 1234],
    ['12,34', 'EUR', 1234],
    ['12', 'USD', 1200],
    ['12.5', 'USD', 1250],
    ['12.', 'USD', 1200],
    ['  7.00 ', 'USD', 700],
    ['-42.50', 'USD', -4250],
    ['-0', 'USD', 0],
    ['0.01', 'USD', 1],
    ['1500', 'JPY', 1500],
    ['1.234', 'KWD', 1234],
    ['90071992547409.91', 'USD', Number.MAX_SAFE_INTEGER],
  ])('parses %j %s as %d', (input, currency, expected) => {
    expect(parseAmountInput(input, currency)).toBe(expected)
  })

  it.each([
    ['', 'USD'],
    ['abc', 'USD'],
    ['10.005', 'USD'],
    ['1.5', 'JPY'],
    ['1,234.56', 'USD'],
    ['+5', 'USD'],
    ['.5', 'USD'],
    ['1e3', 'USD'],
    ['90071992547409.92', 'USD'],
  ])('rejects %j %s', (input, currency) => {
    expect(parseAmountInput(input, currency)).toBeNull()
  })
})
