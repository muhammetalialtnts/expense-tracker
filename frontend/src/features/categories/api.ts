import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { budgetsQueryKey } from '@/features/budgets/api'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'
import { statsQueryKey } from '@/lib/stats-query-key'

export type Category = components['schemas']['CategoryRead']
export type CategoryCreate = components['schemas']['CategoryCreate']
export type CategoryUpdate = components['schemas']['CategoryUpdate']
export type CategoryKind = components['schemas']['CategoryKind']

export const categoriesQueryKey = ['categories'] as const

/** The API's largest page. */
const CATEGORIES_PAGE_SIZE = 100

/** Every category of the user (all pages): expense first, then income, each by name. */
async function fetchAllCategories(): Promise<Category[]> {
  const categories: Category[] = []
  for (let page = 1; ; page += 1) {
    const result = await unwrap(
      apiClient.GET('/api/v1/categories', {
        params: { query: { page, page_size: CATEGORIES_PAGE_SIZE } },
      }),
    )
    categories.push(...result.data)
    if (categories.length >= result.meta.total || result.data.length === 0) return categories
  }
}

export function useCategories() {
  return useQuery({ queryKey: categoriesQueryKey, queryFn: fetchAllCategories })
}

export function useCreateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CategoryCreate) => unwrap(apiClient.POST('/api/v1/categories', { body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: categoriesQueryKey }),
  })
}

interface UpdateCategoryArgs {
  id: string
  body: CategoryUpdate
}

/** `PATCH /categories/{id}`: only the fields sent change; `parent_id: null` moves it to the top. */
export function useUpdateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: UpdateCategoryArgs) =>
      unwrap(
        apiClient.PATCH('/api/v1/categories/{category_id}', {
          params: { path: { category_id: id } },
          body,
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: categoriesQueryKey }),
        queryClient.invalidateQueries({ queryKey: statsQueryKey }),
      ]),
  })
}

interface DeleteCategoryArgs {
  id: string
  /** Where its transactions move; the API requires one if the category has any. */
  replacementId?: string
}

export function useDeleteCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, replacementId }: DeleteCategoryArgs) =>
      unwrap(
        apiClient.DELETE('/api/v1/categories/{category_id}', {
          params: {
            path: { category_id: id },
            ...(replacementId && { query: { replacement_id: replacementId } }),
          },
        }),
      ),
    // A deleted category takes its budgets with it.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: categoriesQueryKey }),
        queryClient.invalidateQueries({ queryKey: budgetsQueryKey }),
        queryClient.invalidateQueries({ queryKey: statsQueryKey }),
      ]),
  })
}
