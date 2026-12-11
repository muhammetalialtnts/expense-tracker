import {
  budgetBarValue,
  budgetStatus,
  changeTone,
  formatPercent,
  formatPercentChange,
  NO_CHANGE_TEXT,
} from './dashboard-display'

describe('formatPercentChange', () => {
  it.each([
    [12, '+12%'],
    [-5, '-5%'],
    [0, '0%'],
    [250, '+250%'],
  ])('%d → %s', (percent, text) => {
    expect(formatPercentChange(percent, 'en-US')).toBe(text)
  })

  it('shows a dash when there is nothing to compare with', () => {
    expect(formatPercentChange(null, 'en-US')).toBe(NO_CHANGE_TEXT)
  })
})

describe('formatPercent', () => {
  it('follows the locale', () => {
    expect(formatPercent(85, 'en-US')).toBe('85%')
    expect(formatPercent(85, 'tr-TR')).toBe('%85')
  })
})

describe('changeTone', () => {
  it.each([
    ['income', 10, 'positive'],
    ['income', -10, 'negative'],
    ['net', 10, 'positive'],
    ['net', -10, 'negative'],
    ['expense', 10, 'negative'],
    ['expense', -10, 'positive'],
    ['expense', 0, 'neutral'],
    ['income', null, 'neutral'],
    ['expense', null, 'neutral'],
  ] as const)('%s changing by %j is %s', (metric, percent, tone) => {
    expect(changeTone(metric, percent)).toBe(tone)
  })
})

describe('budgetStatus', () => {
  it.each([
    [0, 10_000, 'ok'],
    [79, 2_100, 'ok'],
    [80, 2_000, 'warning'],
    [100, 0, 'warning'],
    // Rounded down to 100, but 1 cent over.
    [100, -1, 'danger'],
    [150, -5_000, 'danger'],
  ] as const)('%d%% used with %d left is %s', (percent, remaining, status) => {
    expect(budgetStatus(percent, remaining)).toBe(status)
  })
})

describe('budgetBarValue', () => {
  it.each([
    [-3, 0],
    [42, 42],
    [180, 100],
  ])('%d → %d', (percent, value) => {
    expect(budgetBarValue(percent)).toBe(value)
  })
})
