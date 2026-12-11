import {
  formatIsoDate,
  formatIsoDayMonth,
  formatIsoMonth,
  isIsoDate,
  isoToLocalDate,
  localDateToIso,
  todayInTimeZone,
} from './dates'

describe('isIsoDate', () => {
  it.each(['2026-03-31', '2028-02-29'])('accepts %s', (value) => {
    expect(isIsoDate(value)).toBe(true)
  })

  it.each(['2026-02-30', '2027-02-29', '2026-13-01', '2026-3-1', '31/03/2026', ''])(
    'rejects %j',
    (value) => {
      expect(isIsoDate(value)).toBe(false)
    },
  )
})

describe('todayInTimeZone', () => {
  // 23:30 UTC on 31 Dec is already 1 Jan in Istanbul (UTC+3) but still 31 Dec in New York.
  const now = new Date('2026-12-31T23:30:00Z')

  it('uses the given time zone, not the browser’s', () => {
    expect(todayInTimeZone('Europe/Istanbul', now)).toBe('2027-01-01')
    expect(todayInTimeZone('America/New_York', now)).toBe('2026-12-31')
  })
})

describe('local dates', () => {
  it('round-trips a calendar day without shifting it', () => {
    expect(localDateToIso(isoToLocalDate('2026-03-01'))).toBe('2026-03-01')
  })

  it('formats a calendar date for people', () => {
    expect(formatIsoDate('2026-03-01', 'en-GB')).toBe('1 Mar 2026')
  })

  it('formats months and day-month labels for charts', () => {
    expect(formatIsoMonth('2026-03-01', 'en-GB')).toBe('Mar 2026')
    expect(formatIsoDayMonth('2026-03-31', 'en-GB')).toBe('31 Mar')
  })
})
