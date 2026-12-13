import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'

import { useInvalidateMoney } from '@/features/transactions/api'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

import { householdsQueryKey } from './query-keys'

export type SharedExpense = components['schemas']['SharedExpenseRead']
export type Settlement = components['schemas']['SettlementRead']
export type SettlementCreate = components['schemas']['SettlementCreate']
export type SettlementAccount = components['schemas']['SettlementAccount']
export type Balances = components['schemas']['BalancesRead']
export type PaymentSuggestion = components['schemas']['PaymentSuggestion']

export const LEDGER_PAGE_SIZE = 20

export function useBalances(householdId: string) {
  return useQuery({
    queryKey: [...householdsQueryKey, householdId, 'balances'],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/households/{household_id}/balances', {
          params: { path: { household_id: householdId } },
        }),
      ),
  })
}

/** One page of shared expenses, newest first. The previous page stays while the next loads. */
export function useSharedExpenses(householdId: string, page: number) {
  return useQuery({
    queryKey: [...householdsQueryKey, householdId, 'expenses', page],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/households/{household_id}/expenses', {
          params: {
            path: { household_id: householdId },
            query: { page, page_size: LEDGER_PAGE_SIZE },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  })
}

export function useSettlements(householdId: string, page: number) {
  return useQuery({
    queryKey: [...householdsQueryKey, householdId, 'settlements', page],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/households/{household_id}/settlements', {
          params: {
            path: { household_id: householdId },
            query: { page, page_size: LEDGER_PAGE_SIZE },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  })
}

export function useRecordSettlement(householdId: string) {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: (body: SettlementCreate) =>
      unwrap(
        apiClient.POST('/api/v1/households/{household_id}/settlements', {
          params: { path: { household_id: householdId } },
          body,
        }),
      ),
    onSuccess: invalidate,
  })
}

interface AddSettlementArgs {
  settlementId: string
  body: SettlementAccount
}

/** Put a payment the other person recorded into one of your own accounts. */
export function useAddSettlementToAccount(householdId: string) {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: ({ settlementId, body }: AddSettlementArgs) =>
      unwrap(
        apiClient.POST('/api/v1/households/{household_id}/settlements/{settlement_id}/account', {
          params: { path: { household_id: householdId, settlement_id: settlementId } },
          body,
        }),
      ),
    onSuccess: invalidate,
  })
}

export function useDeleteSettlement(householdId: string) {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: (settlementId: string) =>
      unwrap(
        apiClient.DELETE('/api/v1/households/{household_id}/settlements/{settlement_id}', {
          params: { path: { household_id: householdId, settlement_id: settlementId } },
        }),
      ),
    onSuccess: invalidate,
  })
}
