import { QueryClient } from '@tanstack/react-query'

import { ApiError } from '@/lib/api-client'

const STALE_TIME_MS = 30_000
const MAX_RETRIES = 2

/** Retry network and server errors, but never 4xx: repeating a bad request won't fix it. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.isClientError) return false
  return failureCount < MAX_RETRIES
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        retry: shouldRetry,
      },
      mutations: {
        retry: false,
      },
    },
  })
}
