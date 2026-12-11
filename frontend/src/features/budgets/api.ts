import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type Budget = components['schemas']['BudgetRead']
export type BudgetCreate = components['schemas']['BudgetCreate']
export type BudgetUpdate = components['schemas']['BudgetUpdate']

export const budgetsQueryKey = ['budgets'] as const

/** The API's largest page. */
const BUDGETS_PAGE_SIZE = 100

/** Every budget of one month (all pages), by category name. */
async function fetchMonthBudgets(month: string): Promise<Budget[]> {
  const budgets: Budget[] = []
  for (let page = 1; ; page += 1) {
    const result = await unwrap(
      apiClient.GET('/api/v1/budgets', {
        params: { query: { month, page, page_size: BUDGETS_PAGE_SIZE } },
      }),
    )
    budgets.push(...result.data)
    if (budgets.length >= result.meta.total || result.data.length === 0) return budgets
  }
}

/** One month's budgets. The previous month stays shown while the next one loads. */
export function useBudgets(month: string) {
  return useQuery({
    queryKey: [...budgetsQueryKey, month],
    queryFn: () => fetchMonthBudgets(month),
    placeholderData: keepPreviousData,
  })
}

/**
 * Any budget change can move other months too (rollover carries this month's leftover into the
 * next), so every cached month is refreshed.
 */
function useInvalidateBudgets() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: budgetsQueryKey })
}

export function useCreateBudget() {
  const invalidate = useInvalidateBudgets()
  return useMutation({
    mutationFn: (body: BudgetCreate) => unwrap(apiClient.POST('/api/v1/budgets', { body })),
    onSuccess: invalidate,
  })
}

interface UpdateBudgetArgs {
  id: string
  body: BudgetUpdate
}

/** `PATCH /budgets/{id}`: only the amount and rollover can change. */
export function useUpdateBudget() {
  const invalidate = useInvalidateBudgets()
  return useMutation({
    mutationFn: ({ id, body }: UpdateBudgetArgs) =>
      unwrap(
        apiClient.PATCH('/api/v1/budgets/{budget_id}', {
          params: { path: { budget_id: id } },
          body,
        }),
      ),
    onSuccess: invalidate,
  })
}

export function useDeleteBudget() {
  const invalidate = useInvalidateBudgets()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        apiClient.DELETE('/api/v1/budgets/{budget_id}', {
          params: { path: { budget_id: id } },
        }),
      ),
    onSuccess: invalidate,
  })
}
