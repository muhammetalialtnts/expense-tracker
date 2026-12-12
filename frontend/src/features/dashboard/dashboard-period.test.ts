import {
  clipToToday,
  currentMonth,
  DEFAULT_PERIOD,
  parsePeriod,
  periodRange,
  trendRange,
} from './dashboard-period'

describe('parsePeriod', () => {
  it.each(['this-month', 'last-month', 'last-3-months', 'year-to-date'] as const)(
    'accepts %s',
    (value) => {
      expect(parsePeriod(value)).toBe(value)
    },
  )

  it.each([null, '', 'last-week', 'THIS-MONTH'])('falls back to the default for %j', (value) => {
    expect(parsePeriod(value)).toBe(DEFAULT_PERIOD)
  })
})

describe('periodRange', () => {
  it.each([
    ['this-month', '2026-03-15', '2026-03-01', '2026-03-31'],
    ['this-month', '2028-02-10', '2028-02-01', '2028-02-29'],
    ['last-month', '2026-03-31', '2026-02-01', '2026-02-28'],
    ['last-month', '2026-01-05', '2025-12-01', '2025-12-31'],
    ['last-3-months', '2026-03-15', '2026-01-01', '2026-03-31'],
    ['last-3-months', '2026-02-01', '2025-12-01', '2026-02-28'],
    ['year-to-date', '2026-03-15', '2026-01-01', '2026-03-15'],
    ['year-to-date', '2026-01-01', '2026-01-01', '2026-01-01'],
  ] as const)('%s on %s is %s to %s', (period, today, dateFrom, dateTo) => {
    expect(periodRange(period, today)).toEqual({ dateFrom, dateTo })
  })
})

describe('trendRange', () => {
  it('covers six whole months ending with the current one', () => {
    expect(trendRange('2026-03-15')).toEqual({ dateFrom: '2025-10-01', dateTo: '2026-03-31' })
  })

  it('crosses the year boundary', () => {
    expect(trendRange('2026-02-11')).toEqual({ dateFrom: '2025-09-01', dateTo: '2026-02-28' })
  })
})

describe('clipToToday', () => {
  it('stops a range that runs past today', () => {
    expect(clipToToday({ dateFrom: '2026-03-01', dateTo: '2026-03-31' }, '2026-03-15')).toEqual({
      dateFrom: '2026-03-01',
      dateTo: '2026-03-15',
    })
  })

  it('keeps a range that ends before today', () => {
    const range = { dateFrom: '2026-02-01', dateTo: '2026-02-28' }
    expect(clipToToday(range, '2026-03-15')).toBe(range)
  })

  it('leaves a range that is wholly in the future alone', () => {
    const range = { dateFrom: '2026-04-01', dateTo: '2026-04-30' }
    expect(clipToToday(range, '2026-03-15')).toBe(range)
  })
})

describe('currentMonth', () => {
  it('is the API month format', () => {
    expect(currentMonth('2026-03-15')).toBe('2026-03')
  })
})
