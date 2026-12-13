import { useQuery } from '@tanstack/react-query'

import { transactionsQueryKey } from '@/features/transactions/api'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'
import { statsQueryKey } from '@/lib/stats-query-key'

import type { DateRange } from './dashboard-period'

export type Summary = components['schemas']['SummaryRead']
export type UpcomingOccurrence = components['schemas']['UpcomingOccurrenceRead']
export type Budget = components['schemas']['BudgetRead']

/**
 * The dashboard's read-only queries. The upcoming-payments and budgets hooks live here for now so
 * the dashboard does not depend on the recurring (T-034) and budgets (T-041) pages; their keys start
 * with `recurring` / `budgets`, so those features' mutations can invalidate them by prefix.
 */
export const recurringQueryKey = ['recurring'] as const
export const budgetsQueryKey = ['budgets'] as const

/** Window of the "upcoming payments" card. */
export const UPCOMING_DAYS = 7
export const RECENT_TRANSACTIONS_COUNT = 5
/** The API's largest page: a month rarely has more budgets than this. */
const BUDGETS_PAGE_SIZE = 100

export interface StatsParams extends DateRange {
  currency: string
  /**
   * One total in the default currency (then `currency` is that currency) instead of only `currency`.
   * Part of every query key, so the two views never share cached answers.
   */
  convert: boolean
}

function statsQuery({ dateFrom, dateTo, currency, convert }: StatsParams) {
  return { date_from: dateFrom, date_to: dateTo, currency, convert }
}

export function useSummary(params: StatsParams) {
  return useQuery({
    queryKey: [...statsQueryKey, 'summary', params],
    queryFn: () =>
      unwrap(apiClient.GET('/api/v1/stats/summary', { params: { query: statsQuery(params) } })),
  })
}

export function useSpendingByCategory(params: StatsParams) {
  return useQuery({
    queryKey: [...statsQueryKey, 'by-category', params],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/stats/by-category', {
          params: { query: { ...statsQuery(params), kind: 'expense' } },
        }),
      ),
  })
}

export function useMonthlyTimeseries(params: StatsParams) {
  return useQuery({
    queryKey: [...statsQueryKey, 'timeseries', 'month', params],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/stats/timeseries', {
          params: { query: { ...statsQuery(params), interval: 'month' } },
        }),
      ),
  })
}

/** End-of-day balance of all the user's accounts in `currency`. */
export function useBalanceHistory(params: StatsParams) {
  return useQuery({
    queryKey: [...statsQueryKey, 'balance-history', params],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/stats/balance-history', { params: { query: statsQuery(params) } }),
      ),
  })
}

export function useUpcomingPayments(days = UPCOMING_DAYS) {
  return useQuery({
    queryKey: [...recurringQueryKey, 'upcoming', days],
    queryFn: () =>
      unwrap(apiClient.GET('/api/v1/recurring/upcoming', { params: { query: { days } } })),
  })
}

/** Budgets of one month (`"YYYY-MM"`) with spent / remaining / percent used. */
export function useMonthBudgets(month: string) {
  return useQuery({
    queryKey: [...budgetsQueryKey, { month }],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/budgets', {
          params: { query: { month, page_size: BUDGETS_PAGE_SIZE } },
        }),
      ),
  })
}

/** Newest first; under the transactions key, so adding or editing a transaction refreshes it. */
export function useRecentTransactions() {
  return useQuery({
    queryKey: [...transactionsQueryKey, 'recent'],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/transactions', {
          params: {
            query: { sort: '-occurred_on', page: 1, page_size: RECENT_TRANSACTIONS_COUNT },
          },
        }),
      ),
  })
}
