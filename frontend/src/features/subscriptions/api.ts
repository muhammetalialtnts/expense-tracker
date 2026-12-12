import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { categoriesQueryKey } from '@/features/categories/api'
import { recurringQueryKey } from '@/features/recurring/query-key'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type Catalogue = components['schemas']['CatalogueRead']
export type CatalogueService = components['schemas']['ServiceRead']
export type CataloguePlan = components['schemas']['PlanRead']
export type CatalogueCategory = components['schemas']['SubscriptionCategoryRead']
export type SubscriptionCategoryKey = components['schemas']['SubscriptionCategory']
export type SubscriptionCreate = components['schemas']['SubscriptionCreate']
export type SubscriptionSummary = components['schemas']['SubscriptionSummaryRead']
export type CurrencyCost = components['schemas']['CurrencyCostRead']

/** The catalogue ships with the server, so it only changes when a new version is deployed. */
export function useCatalogue() {
  return useQuery({
    queryKey: ['subscription-catalogue'],
    queryFn: () => unwrap(apiClient.GET('/api/v1/subscriptions/catalogue')),
    staleTime: Infinity,
  })
}

/**
 * Under the recurring prefix: every change to a recurring payment can change the costs. With
 * `convert` the total is in the default currency, which is in the key so changing it in Settings
 * fetches again.
 */
export function useSubscriptionSummary(convert: boolean, defaultCurrency: string) {
  return useQuery({
    queryKey: [...recurringQueryKey, 'subscription-summary', { convert, defaultCurrency }],
    queryFn: () =>
      unwrap(apiClient.GET('/api/v1/subscriptions/summary', { params: { query: { convert } } })),
  })
}

/** Adds a recurring payment; the matching category is created if the user has none. */
export function useCreateSubscription() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: SubscriptionCreate) =>
      unwrap(apiClient.POST('/api/v1/subscriptions', { body })),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: recurringQueryKey }),
        queryClient.invalidateQueries({ queryKey: categoriesQueryKey }),
      ]),
  })
}
