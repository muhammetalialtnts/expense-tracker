import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { accountsQueryKey } from '@/features/accounts/api'
import { budgetsQueryKey } from '@/features/budgets/api'
import { transactionsQueryKey } from '@/features/transactions/api'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'
import { statsQueryKey } from '@/lib/stats-query-key'

import { recurringQueryKey } from './query-key'

export type RecurringPayment = components['schemas']['RecurringPaymentRead']
export type LastPayment = components['schemas']['LastPaymentRead']
export type RecurringPaymentCreate = components['schemas']['RecurringPaymentCreate']
export type RecurringPaymentUpdate = components['schemas']['RecurringPaymentUpdate']
export type RecurringPaymentPay = components['schemas']['RecurringPaymentPay']
export type RecurringType = components['schemas']['RecurringType']
export type RecurringStatus = components['schemas']['RecurringStatus']
export type Frequency = components['schemas']['Frequency']
export type UpcomingPayments = components['schemas']['UpcomingPaymentsRead']
export type UpcomingOccurrence = components['schemas']['UpcomingOccurrenceRead']

/** The API's largest page. */
const RECURRING_PAGE_SIZE = 100

/** How far ahead the upcoming view looks. */
export const UPCOMING_DAYS = 30

/** Every recurring payment of the user (all pages): soonest due first, ended last. */
async function fetchAllRecurringPayments(): Promise<RecurringPayment[]> {
  const payments: RecurringPayment[] = []
  for (let page = 1; ; page += 1) {
    const result = await unwrap(
      apiClient.GET('/api/v1/recurring', {
        params: { query: { page, page_size: RECURRING_PAGE_SIZE } },
      }),
    )
    payments.push(...result.data)
    if (payments.length >= result.meta.total || result.data.length === 0) return payments
  }
}

export function useRecurringPayments() {
  return useQuery({
    queryKey: [...recurringQueryKey, 'list'],
    queryFn: fetchAllRecurringPayments,
  })
}

/** One recurring payment; idle while `id` is `null`. */
export function useRecurringPayment(id: string | null) {
  return useQuery({
    queryKey: [...recurringQueryKey, 'detail', id],
    queryFn: id
      ? () =>
          unwrap(
            apiClient.GET('/api/v1/recurring/{payment_id}', {
              params: { path: { payment_id: id } },
            }),
          )
      : skipToken,
  })
}

/** Unpaid occurrences of active payments in the next `days` days, overdue ones included. */
export function useUpcomingPayments(days = UPCOMING_DAYS) {
  return useQuery({
    queryKey: [...recurringQueryKey, 'upcoming', days],
    queryFn: () =>
      unwrap(apiClient.GET('/api/v1/recurring/upcoming', { params: { query: { days } } })),
  })
}

function useInvalidateRecurring() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: recurringQueryKey })
}

export function useCreateRecurringPayment() {
  const invalidate = useInvalidateRecurring()
  return useMutation({
    mutationFn: (body: RecurringPaymentCreate) =>
      unwrap(apiClient.POST('/api/v1/recurring', { body })),
    onSuccess: invalidate,
  })
}

interface UpdateRecurringArgs {
  id: string
  body: RecurringPaymentUpdate
}

/** `PATCH /recurring/{id}`: only the fields sent change; the type is fixed. */
export function useUpdateRecurringPayment() {
  const invalidate = useInvalidateRecurring()
  return useMutation({
    mutationFn: ({ id, body }: UpdateRecurringArgs) =>
      unwrap(
        apiClient.PATCH('/api/v1/recurring/{payment_id}', {
          params: { path: { payment_id: id } },
          body,
        }),
      ),
    onSuccess: invalidate,
  })
}

/**
 * Pause and resume. A `409` means the list was out of date (e.g. the payment ended meanwhile), so
 * the list is refreshed after failures too.
 */
export function usePauseRecurringPayment() {
  const invalidate = useInvalidateRecurring()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        apiClient.POST('/api/v1/recurring/{payment_id}/pause', {
          params: { path: { payment_id: id } },
        }),
      ),
    onSettled: invalidate,
  })
}

export function useResumeRecurringPayment() {
  const invalidate = useInvalidateRecurring()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        apiClient.POST('/api/v1/recurring/{payment_id}/resume', {
          params: { path: { payment_id: id } },
        }),
      ),
    onSettled: invalidate,
  })
}

/** Recurring payments create, delete and unlink transactions, which change balances and budgets. */
function useInvalidateRecurringAndMoney() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: recurringQueryKey }),
      queryClient.invalidateQueries({ queryKey: transactionsQueryKey }),
      queryClient.invalidateQueries({ queryKey: accountsQueryKey }),
      queryClient.invalidateQueries({ queryKey: statsQueryKey }),
      queryClient.invalidateQueries({ queryKey: budgetsQueryKey }),
    ])
}

interface PayRecurringArgs {
  id: string
  body: RecurringPaymentPay
}

/**
 * "Mark as paid": posts the occurrence at `next_due_date` as a transaction. Refreshed after failures
 * too, since `OCCURRENCE_ALREADY_POSTED` means the job (or another tab) already paid it.
 */
export function usePayRecurringPayment() {
  const invalidate = useInvalidateRecurringAndMoney()
  return useMutation({
    mutationFn: ({ id, body }: PayRecurringArgs) =>
      unwrap(
        apiClient.POST('/api/v1/recurring/{payment_id}/pay', {
          params: { path: { payment_id: id } },
          body,
        }),
      ),
    onSettled: invalidate,
  })
}

interface UndoRecurringArgs {
  id: string
  /** The payment's `last_payment`, so a second click can't undo an earlier one too. */
  transactionId: string
}

/**
 * Deletes the latest payment's transaction and makes its due date unpaid again. Refreshed after
 * failures too: a `409` means it isn't the latest payment any more.
 */
export function useUndoRecurringPayment() {
  const invalidate = useInvalidateRecurringAndMoney()
  return useMutation({
    mutationFn: ({ id, transactionId }: UndoRecurringArgs) =>
      unwrap(
        apiClient.POST('/api/v1/recurring/{payment_id}/undo-pay', {
          params: { path: { payment_id: id } },
          body: { transaction_id: transactionId },
        }),
      ),
    onSettled: invalidate,
  })
}

/** Its transactions stay; only their link to the payment is cleared. */
export function useDeleteRecurringPayment() {
  const invalidate = useInvalidateRecurringAndMoney()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        apiClient.DELETE('/api/v1/recurring/{payment_id}', {
          params: { path: { payment_id: id } },
        }),
      ),
    onSuccess: invalidate,
  })
}
