import {
  changeFilters,
  clearFilters,
  DEFAULT_SORT,
  hasActiveFilters,
  nextSort,
  parseTransactionFilters,
  toSearchParams,
} from './transaction-filters'

const ACCOUNT = '00000000-0000-4000-8000-0000000000a1'
const TAG = '00000000-0000-4000-8000-0000000000b2'

function parse(query: string) {
  return parseTransactionFilters(new URLSearchParams(query))
}

describe('parseTransactionFilters', () => {
  it('reads every filter from the URL', () => {
    expect(
      parse(
        `from=2026-03-01&to=2026-03-31&account=${ACCOUNT}&type=expense&q=+coffee+&sort=-amount&page=3`,
      ),
    ).toEqual({
      dateFrom: '2026-03-01',
      dateTo: '2026-03-31',
      accountId: ACCOUNT,
      categoryId: undefined,
      type: 'expense',
      search: 'coffee',
      sort: '-amount',
      page: 3,
    })
  })

  it('reads the tag filter and drops a malformed one', () => {
    expect(parse(`tag=${TAG}`)).toMatchObject({ tagId: TAG })
    expect(parse('tag=work').tagId).toBeUndefined()
    expect(hasActiveFilters(parse(`tag=${TAG}`))).toBe(true)
  })

  it('falls back to the defaults for an empty URL', () => {
    expect(parse('')).toEqual({ sort: DEFAULT_SORT, page: 1 })
  })

  it('drops values the API would reject', () => {
    expect(parse('from=2026-02-30&account=not-a-uuid&type=refund&sort=name&page=-2&q=+++')).toEqual(
      { sort: DEFAULT_SORT, page: 1 },
    )
  })

  it('swaps a reversed date range', () => {
    expect(parse('from=2026-03-31&to=2026-03-01')).toMatchObject({
      dateFrom: '2026-03-01',
      dateTo: '2026-03-31',
    })
  })
})

describe('toSearchParams', () => {
  it('round-trips and leaves defaults out of the URL', () => {
    const filters = parse(`account=${ACCOUNT}&q=rent&page=2`)

    expect(toSearchParams(filters).toString()).toBe(`account=${ACCOUNT}&q=rent&page=2`)
    expect(toSearchParams(parse('sort=-occurred_on&page=1')).toString()).toBe('')
    expect(toSearchParams(parse(`tag=${TAG}`)).toString()).toBe(`tag=${TAG}`)
  })
})

describe('changing filters', () => {
  it('goes back to page 1 on any change', () => {
    expect(changeFilters(parse('page=4'), { type: 'income' })).toMatchObject({
      type: 'income',
      page: 1,
    })
  })

  it('clears filters but keeps the sort', () => {
    const filters = parse('type=income&q=salary&sort=amount&page=2')

    expect(hasActiveFilters(filters)).toBe(true)
    expect(clearFilters(filters)).toEqual({ sort: 'amount', page: 1 })
    expect(hasActiveFilters(clearFilters(filters))).toBe(false)
  })

  it('sorts a column descending first, then ascending', () => {
    expect(nextSort('-occurred_on', 'amount')).toBe('-amount')
    expect(nextSort('-amount', 'amount')).toBe('amount')
    expect(nextSort('amount', 'amount')).toBe('-amount')
  })
})
