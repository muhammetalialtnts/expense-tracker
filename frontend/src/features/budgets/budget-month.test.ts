import {
  addMonths,
  formatMonth,
  isMonth,
  monthOfDate,
  readMonthParam,
  toMonthSearchParams,
} from './budget-month'

describe('isMonth', () => {
  it.each([
    ['2026-12', true],
    ['2026-01', true],
    ['0001-01', true],
    ['9999-12', true],
    ['2026-13', false],
    ['2026-00', false],
    ['2026-1', false],
    ['26-01', false],
    ['0000-01', false],
    ['2026-01-01', false],
    ['', false],
  ])('%s → %s', (value, expected) => {
    expect(isMonth(value)).toBe(expected)
  })
})

describe('addMonths', () => {
  it.each([
    ['2026-12', 1, '2027-01'],
    ['2027-01', -1, '2026-12'],
    ['2026-03', -1, '2026-02'],
    ['2026-03', 0, '2026-03'],
    ['2026-03', 12, '2027-03'],
    ['2026-03', -15, '2024-12'],
    ['0001-01', -1, '0000-12'],
  ])('%s %+d → %s', (month, delta, expected) => {
    expect(addMonths(month, delta)).toBe(expected)
  })
})

describe('monthOfDate', () => {
  it('keeps the year and month of an ISO date', () => {
    expect(monthOfDate('2026-12-31')).toBe('2026-12')
  })
})

describe('formatMonth', () => {
  it('names the month without shifting it in any time zone', () => {
    expect(formatMonth('2026-01', 'en-GB')).toBe('January 2026')
    expect(formatMonth('2026-12', 'en-US')).toBe('December 2026')
  })
})

describe('readMonthParam', () => {
  it('reads a valid month from the URL', () => {
    expect(readMonthParam(new URLSearchParams('month=2025-06'), '2026-12')).toBe('2025-06')
  })

  it.each(['', 'month=', 'month=2026-13', 'month=june'])(
    'falls back to the current month for "%s"',
    (query) => {
      expect(readMonthParam(new URLSearchParams(query), '2026-12')).toBe('2026-12')
    },
  )
})

describe('toMonthSearchParams', () => {
  it('leaves the current month out of the URL', () => {
    expect(toMonthSearchParams('2026-12', '2026-12').toString()).toBe('')
  })

  it('puts any other month in the URL', () => {
    expect(toMonthSearchParams('2026-11', '2026-12').toString()).toBe('month=2026-11')
  })
})
