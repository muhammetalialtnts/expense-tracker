import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

import { householdsQueryKey, splitsQueryKey } from './query-keys'

export type Split = components['schemas']['SharedExpenseRead']
export type SplitWrite = components['schemas']['SplitWrite']

const SPLIT_NOT_FOUND = 'SPLIT_NOT_FOUND'

export function splitKey(transactionId: string) {
  return [...splitsQueryKey, transactionId] as const
}

/** How a transaction is split with a household, or `null` when it is not split. */
export function useSplit(transactionId: string | null) {
  return useQuery({
    queryKey: splitKey(transactionId ?? ''),
    enabled: transactionId !== null,
    queryFn: async (): Promise<Split | null> => {
      try {
        return await unwrap(
          apiClient.GET('/api/v1/transactions/{transaction_id}/split', {
            params: { path: { transaction_id: transactionId ?? '' } },
          }),
        )
      } catch (error) {
        if (error instanceof ApiError && error.code === SPLIT_NOT_FOUND) return null
        throw error
      }
    },
  })
}

function useRefreshSplits() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: splitsQueryKey }),
      queryClient.invalidateQueries({ queryKey: householdsQueryKey }),
    ])
}

interface SaveSplitArgs {
  transactionId: string
  body: SplitWrite
}

/** Split a transaction, or replace its split. */
export function useSaveSplit() {
  const refresh = useRefreshSplits()
  return useMutation({
    mutationFn: ({ transactionId, body }: SaveSplitArgs) =>
      unwrap(
        apiClient.PUT('/api/v1/transactions/{transaction_id}/split', {
          params: { path: { transaction_id: transactionId } },
          body,
        }),
      ),
    onSuccess: refresh,
  })
}

export function useRemoveSplit() {
  const refresh = useRefreshSplits()
  return useMutation({
    mutationFn: (transactionId: string) =>
      unwrap(
        apiClient.DELETE('/api/v1/transactions/{transaction_id}/split', {
          params: { path: { transaction_id: transactionId } },
        }),
      ),
    onSuccess: refresh,
  })
}
