import { isIsoDate } from '@/lib/dates'

import type { TransactionSort, TransactionType } from './api'

/**
 * The list's filters, sort and page. They live in the URL query (`?type=expense&page=2`), so a
 * filtered view can be bookmarked, shared and survives a reload. Bad values in a hand-edited URL
 * are dropped instead of being sent to the API.
 */
export interface TransactionFilters {
  dateFrom?: string
  dateTo?: string
  accountId?: string
  categoryId?: string
  tagId?: string
  type?: TransactionType
  search?: string
  sort: TransactionSort
  page: number
}

/** The types a person can add. Repayments are made from a household payment instead. */
export const NEW_TRANSACTION_TYPES = [
  'expense',
  'income',
  'transfer',
] as const satisfies readonly TransactionType[]

export const TRANSACTION_TYPES = [
  ...NEW_TRANSACTION_TYPES,
  'repayment',
] as const satisfies readonly TransactionType[]

export const DEFAULT_SORT: TransactionSort = '-occurred_on'
const SORTS = [
  '-occurred_on',
  'occurred_on',
  '-amount',
  'amount',
  '-created_at',
  'created_at',
] as const satisfies readonly TransactionSort[]

const FIRST_PAGE = 1
/** Same limit as the API's `SEARCH_MAX_LENGTH`. */
export const SEARCH_MAX_LENGTH = 100
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** URL parameter names. */
const PARAM = {
  dateFrom: 'from',
  dateTo: 'to',
  accountId: 'account',
  categoryId: 'category',
  tagId: 'tag',
  type: 'type',
  search: 'q',
  sort: 'sort',
  page: 'page',
} as const

function oneOf<T extends string>(values: readonly T[], value: string | null): T | undefined {
  return values.find((candidate) => candidate === value)
}

function uuidOrUndefined(value: string | null): string | undefined {
  return value !== null && UUID_PATTERN.test(value) ? value : undefined
}

function dateOrUndefined(value: string | null): string | undefined {
  return value !== null && isIsoDate(value) ? value : undefined
}

function pageNumber(value: string | null): number {
  const page = Number(value)
  return Number.isSafeInteger(page) && page >= FIRST_PAGE ? page : FIRST_PAGE
}

export function parseTransactionFilters(params: URLSearchParams): TransactionFilters {
  const search = params.get(PARAM.search)?.trim().slice(0, SEARCH_MAX_LENGTH)
  let dateFrom = dateOrUndefined(params.get(PARAM.dateFrom))
  let dateTo = dateOrUndefined(params.get(PARAM.dateTo))
  // The API rejects a reversed range; swapping matches what the person most likely meant.
  if (dateFrom && dateTo && dateFrom > dateTo) [dateFrom, dateTo] = [dateTo, dateFrom]

  return {
    dateFrom,
    dateTo,
    accountId: uuidOrUndefined(params.get(PARAM.accountId)),
    categoryId: uuidOrUndefined(params.get(PARAM.categoryId)),
    tagId: uuidOrUndefined(params.get(PARAM.tagId)),
    type: oneOf(TRANSACTION_TYPES, params.get(PARAM.type)),
    search: search === '' ? undefined : search,
    sort: oneOf(SORTS, params.get(PARAM.sort)) ?? DEFAULT_SORT,
    page: pageNumber(params.get(PARAM.page)),
  }
}

/** The URL query for `filters`; defaults are left out so a plain list keeps a clean URL. */
export function toSearchParams(filters: TransactionFilters): URLSearchParams {
  const params = new URLSearchParams()
  const set = (name: string, value: string | undefined) => {
    if (value) params.set(name, value)
  }
  set(PARAM.dateFrom, filters.dateFrom)
  set(PARAM.dateTo, filters.dateTo)
  set(PARAM.accountId, filters.accountId)
  set(PARAM.categoryId, filters.categoryId)
  set(PARAM.tagId, filters.tagId)
  set(PARAM.type, filters.type)
  set(PARAM.search, filters.search)
  if (filters.sort !== DEFAULT_SORT) set(PARAM.sort, filters.sort)
  if (filters.page !== FIRST_PAGE) set(PARAM.page, String(filters.page))
  return params
}

type FilterChange = Partial<Omit<TransactionFilters, 'page'>>

/** Apply a filter or sort change. Any change starts again at page 1, so the page always exists. */
export function changeFilters(filters: TransactionFilters, change: FilterChange) {
  return { ...filters, ...change, page: FIRST_PAGE }
}

export function hasActiveFilters(filters: TransactionFilters): boolean {
  const { dateFrom, dateTo, accountId, categoryId, tagId, type, search } = filters
  return [dateFrom, dateTo, accountId, categoryId, tagId, type, search].some(
    (value) => value !== undefined,
  )
}

export function clearFilters(filters: TransactionFilters): TransactionFilters {
  return { sort: filters.sort, page: FIRST_PAGE }
}

/** Clicking a sortable column: newest/largest first, then the other way round. */
export function nextSort(current: TransactionSort, column: 'occurred_on' | 'amount') {
  const descending: TransactionSort = `-${column}`
  return current === descending ? column : descending
}
