import { useQuery } from '@tanstack/react-query'

import { apiClient, unwrap } from '@/lib/api-client'

const HEALTH_REFRESH_MS = 60_000

export const healthQueryKey = ['health'] as const

export function useHealthQuery() {
  return useQuery({
    queryKey: healthQueryKey,
    queryFn: ({ signal }) => unwrap(apiClient.GET('/api/v1/health', { signal })),
    refetchInterval: HEALTH_REFRESH_MS,
    retry: false,
  })
}
