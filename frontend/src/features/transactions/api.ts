import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { accountsQueryKey } from '@/features/accounts/api'
import { budgetsQueryKey } from '@/features/budgets/api'
import { householdsQueryKey, splitsQueryKey } from '@/features/households/query-keys'
import { recurringQueryKey } from '@/features/recurring/query-key'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'
import { statsQueryKey } from '@/lib/stats-query-key'

import type { TransactionFilters } from './transaction-filters'

export type Transaction = components['schemas']['TransactionRead']
export type TransactionCreate = components['schemas']['TransactionCreate']
export type TransactionUpdate = components['schemas']['TransactionUpdate']
export type TransactionType = components['schemas']['TransactionType']
export type TransactionSort = components['schemas']['TransactionSort']

export const transactionsQueryKey = ['transactions'] as const

export const TRANSACTIONS_PAGE_SIZE = 25

/** One page of transactions matching `filters`. The previous page stays shown while the next loads. */
export function useTransactions(filters: TransactionFilters) {
  return useQuery({
    queryKey: [...transactionsQueryKey, filters],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/transactions', {
          params: {
            query: {
              date_from: filters.dateFrom,
              date_to: filters.dateTo,
              account_id: filters.accountId,
              category_id: filters.categoryId,
              type: filters.type,
              tag_id: filters.tagId,
              q: filters.search,
              sort: filters.sort,
              page: filters.page,
              page_size: TRANSACTIONS_PAGE_SIZE,
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  })
}

/**
 * Transactions change balances, budget spending and recurring payments' `last_payment`, and a
 * split one also changes its household's expenses and balances.
 */
export function useInvalidateMoney() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: transactionsQueryKey }),
      queryClient.invalidateQueries({ queryKey: accountsQueryKey }),
      queryClient.invalidateQueries({ queryKey: statsQueryKey }),
      queryClient.invalidateQueries({ queryKey: budgetsQueryKey }),
      queryClient.invalidateQueries({ queryKey: recurringQueryKey }),
      queryClient.invalidateQueries({ queryKey: householdsQueryKey }),
      queryClient.invalidateQueries({ queryKey: splitsQueryKey }),
    ])
}

export function useCreateTransaction() {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: (body: TransactionCreate) =>
      unwrap(apiClient.POST('/api/v1/transactions', { body })),
    onSuccess: invalidate,
  })
}

interface UpdateTransactionArgs {
  id: string
  body: TransactionUpdate
}

/** `PATCH /transactions/{id}`: only the fields sent change; the type is fixed. */
export function useUpdateTransaction() {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: ({ id, body }: UpdateTransactionArgs) =>
      unwrap(
        apiClient.PATCH('/api/v1/transactions/{transaction_id}', {
          params: { path: { transaction_id: id } },
          body,
        }),
      ),
    onSuccess: invalidate,
  })
}

/** Deleting a transfer removes both sides. */
export function useDeleteTransaction() {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        apiClient.DELETE('/api/v1/transactions/{transaction_id}', {
          params: { path: { transaction_id: id } },
        }),
      ),
    onSuccess: invalidate,
  })
}
