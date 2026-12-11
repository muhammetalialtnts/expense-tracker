import {
  defaultReportFilters,
  exportCsvUrl,
  readReportFilters,
  type ReportFilters,
  toSearchParams,
} from './report-filters'

const defaults = defaultReportFilters('2026-03-15', 'EUR')

describe('defaultReportFilters', () => {
  it('is this month’s expenses in the user’s currency', () => {
    expect(defaults).toEqual({
      dateFrom: '2026-03-01',
      dateTo: '2026-03-31',
      kind: 'expense',
      currency: 'EUR',
    })
  })
})

describe('readReportFilters', () => {
  const read = (query: string) => readReportFilters(new URLSearchParams(query), defaults)

  it('uses the defaults for an empty URL', () => {
    expect(read('')).toEqual(defaults)
  })

  it('reads every filter from the URL', () => {
    expect(read('from=2026-01-01&to=2026-02-28&kind=income&currency=USD')).toEqual({
      dateFrom: '2026-01-01',
      dateTo: '2026-02-28',
      kind: 'income',
      currency: 'USD',
    })
  })

  it.each([
    ['from=2026-01-01', 'only one end'],
    ['from=2026-02-01&to=2026-01-01', 'reversed'],
    ['from=2026-02-30&to=2026-03-01', 'an impossible date'],
    ['from=yesterday&to=today', 'not dates'],
  ])('falls back to this month for a bad range (%s: %s)', (query) => {
    expect(read(query)).toMatchObject({ dateFrom: '2026-03-01', dateTo: '2026-03-31' })
  })

  it.each(['kind=transfer', 'currency=usd', 'currency=EURO'])('ignores the invalid %s', (query) => {
    expect(read(query)).toEqual(defaults)
  })
})

describe('toSearchParams', () => {
  it('leaves out whatever equals the default', () => {
    expect(toSearchParams(defaults, defaults).toString()).toBe('')
  })

  it('round-trips through the URL', () => {
    const filters: ReportFilters = {
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
      kind: 'income',
      currency: 'USD',
    }

    const params = toSearchParams(filters, defaults)

    expect(params.toString()).toBe('from=2026-01-01&to=2026-01-31&kind=income&currency=USD')
    expect(readReportFilters(params, defaults)).toEqual(filters)
  })
})

describe('exportCsvUrl', () => {
  it('points at the export endpoint with the date range', () => {
    expect(exportCsvUrl('http://localhost:8000', defaults)).toBe(
      'http://localhost:8000/api/v1/transactions/export.csv?date_from=2026-03-01&date_to=2026-03-31',
    )
  })
})
