import { useQuery } from '@tanstack/react-query'

import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type LatestRates = components['schemas']['LatestRatesRead']
export type LatestRate = components['schemas']['LatestRateRead']

/** Rates change once a day; this only has to notice it while the app stays open. */
const REFRESH_INTERVAL_MS = 60 * 60 * 1000

/** The API answers in the user's default currency, so each one has its own cache entry. */
export function useLatestRates(baseCurrency: string) {
  return useQuery({
    queryKey: ['exchange-rates', 'latest', baseCurrency],
    queryFn: () => unwrap(apiClient.GET('/api/v1/exchange-rates/latest')),
    staleTime: REFRESH_INTERVAL_MS,
    refetchInterval: REFRESH_INTERVAL_MS,
  })
}
