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

/** The catalogue ships with the server, so it only changes when a new version is deployed. */
export function useCatalogue() {
  return useQuery({
    queryKey: ['subscription-catalogue'],
    queryFn: () => unwrap(apiClient.GET('/api/v1/subscriptions/catalogue')),
    staleTime: Infinity,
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
