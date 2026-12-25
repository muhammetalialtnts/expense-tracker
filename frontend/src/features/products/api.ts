import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type Product = components['schemas']['ProductRead']

export const productsQueryKey = ['tracked-products'] as const

/** The server reads a price again after an hour; asking more often than this changes nothing. */
const REFRESH_INTERVAL_MS = 5 * 60 * 1000

/** The products with their prices as last read, newest first. */
export function useProducts() {
  return useQuery({
    queryKey: productsQueryKey,
    queryFn: async () => (await unwrap(apiClient.GET('/api/v1/tracked-products'))).data,
  })
}

function useInvalidateProducts() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: productsQueryKey })
}

/** While the page is open, has the server read old prices again, then reloads the list. */
export function useFreshPrices(hasProducts: boolean) {
  const invalidate = useInvalidateProducts()
  return useQuery({
    // Not under `productsQueryKey`: reloading the list must not ask the shops again.
    queryKey: ['tracked-products-refresh'],
    queryFn: async () => {
      await unwrap(apiClient.POST('/api/v1/tracked-products/refresh'))
      await invalidate()
      return true
    },
    enabled: hasProducts,
    staleTime: REFRESH_INTERVAL_MS,
  })
}

export function useAddProduct() {
  const invalidate = useInvalidateProducts()
  return useMutation({
    mutationFn: (url: string) =>
      unwrap(apiClient.POST('/api/v1/tracked-products', { body: { url } })),
    onSuccess: invalidate,
  })
}

export function useDeleteProduct() {
  const invalidate = useInvalidateProducts()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(
        apiClient.DELETE('/api/v1/tracked-products/{product_id}', {
          params: { path: { product_id: id } },
        }),
      ),
    onSuccess: invalidate,
  })
}
