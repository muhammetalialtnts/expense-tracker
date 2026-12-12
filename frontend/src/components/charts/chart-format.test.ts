import {
  formatAxisMoney,
  formatChartMoney,
  formatShare,
  hasIncomeOrExpense,
  sumMinor,
  toSvgId,
  tooltipItemColor,
  visibleSlices,
} from './chart-format'

describe('sumMinor', () => {
  it('adds integer minor units exactly', () => {
    expect(sumMinor([10, 20, 1005])).toBe(1035)
    expect(sumMinor([])).toBe(0)
  })
})

describe('formatAxisMoney', () => {
  it.each([
    [0, 'USD', '$0'],
    [150000, 'USD', '$1.5K'],
    [250000000, 'USD', '$2.5M'],
    [12345.6, 'USD', '$123'],
  ])('%s %s → %s', (value, currency, expected) => {
    expect(formatAxisMoney(value, currency, 'en-US')).toBe(expected)
  })

  it('returns an empty label for values that are not numbers', () => {
    expect(formatAxisMoney('auto', 'USD')).toBe('')
    expect(formatAxisMoney(Number.NaN, 'USD')).toBe('')
  })
})

describe('formatChartMoney', () => {
  it('formats whole minor units with formatMoney', () => {
    expect(formatChartMoney(120050, 'USD', 'en-US')).toBe('$1,200.50')
    expect(formatChartMoney(-2500, 'EUR', 'en-US')).toBe('-€25.00')
  })

  it.each([[12.5], ['100'], [undefined]])('ignores %s', (value) => {
    expect(formatChartMoney(value, 'USD')).toBeNull()
  })
})

describe('formatShare', () => {
  it.each([
    [1, 3, '33.3%'],
    [3, 4, '75%'],
    [5, 0, '0%'],
  ])('%i of %i → %s', (part, total, expected) => {
    expect(formatShare(part, total, 'en-US')).toBe(expected)
  })
})

describe('toSvgId', () => {
  it('keeps only characters that are safe inside url(#…)', () => {
    expect(toSvgId('«r1»')).toBe('r1')
    expect(toSvgId('_r_1_')).toBe('_r_1_')
  })
})

describe('visibleSlices', () => {
  it('drops empty slices and sorts the rest largest first', () => {
    const slices = visibleSlices([
      { categoryId: 'a', name: 'A', color: '#000', amountMinor: 100 },
      { categoryId: 'b', name: 'B', color: '#000', amountMinor: 0 },
      { categoryId: 'c', name: 'C', color: '#000', amountMinor: 300 },
    ])
    expect(slices.map((slice) => slice.categoryId)).toEqual(['c', 'a'])
  })
})

describe('hasIncomeOrExpense', () => {
  it('is false for no periods or only zeros', () => {
    expect(hasIncomeOrExpense([])).toBe(false)
    expect(hasIncomeOrExpense([{ period: 'p', label: 'P', incomeMinor: 0, expenseMinor: 0 }])).toBe(
      false,
    )
    expect(hasIncomeOrExpense([{ period: 'p', label: 'P', incomeMinor: 0, expenseMinor: 1 }])).toBe(
      true,
    )
  })
})

describe('tooltipItemColor', () => {
  it('prefers the series colour and falls back to the slice fill', () => {
    expect(tooltipItemColor({ color: 'var(--color-x)', payload: { fill: '#f00' } })).toBe(
      'var(--color-x)',
    )
    expect(tooltipItemColor({ payload: { fill: '#f00' } })).toBe('#f00')
    expect(tooltipItemColor({ payload: null })).toBeUndefined()
  })
})

describe('approximate amounts', () => {
  it('marks axis ticks and chart values with a leading "≈" only when asked', () => {
    expect(formatAxisMoney(120_000, 'USD', 'en-US', true)).toBe('≈\u00A0$1.2K')
    expect(formatChartMoney(120050, 'USD', 'en-US', true)).toBe('≈\u00A0$1,200.50')
    expect(formatChartMoney(120050, 'USD', 'en-US')).toBe('$1,200.50')
  })
})
