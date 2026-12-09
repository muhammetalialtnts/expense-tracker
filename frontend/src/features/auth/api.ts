import {
  hashKey,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { ApiError, apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type User = components['schemas']['UserRead']
export type LoginRequest = components['schemas']['LoginRequest']
export type RegisterRequest = components['schemas']['RegisterRequest']

export const meQueryKey = ['auth', 'me'] as const

const UNAUTHORIZED_STATUS = 401

/**
 * The session cookie is httpOnly, so `/auth/me` is the only way to know who is signed in.
 * A 401 is an expected answer ("nobody"), so it resolves to `null` instead of failing the query.
 */
export async function fetchCurrentUser(signal?: AbortSignal): Promise<User | null> {
  try {
    return await unwrap(apiClient.GET('/api/v1/auth/me', { signal }))
  } catch (error) {
    if (error instanceof ApiError && error.status === UNAUTHORIZED_STATUS) return null
    throw error
  }
}

export function useMeQuery() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: ({ signal }) => fetchCurrentUser(signal),
  })
}

export function useLoginMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: LoginRequest) => unwrap(apiClient.POST('/api/v1/auth/login', { body })),
    onSuccess: (user) => {
      queryClient.setQueryData(meQueryKey, user)
    },
  })
}

export function useRegisterMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: RegisterRequest) =>
      unwrap(apiClient.POST('/api/v1/auth/register', { body })),
    onSuccess: (user) => {
      queryClient.setQueryData(meQueryKey, user)
    },
  })
}

export function useLogoutMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(apiClient.POST('/api/v1/auth/logout')),
    onSuccess: () => {
      forgetSignedInUser(queryClient)
    },
  })
}

/** Mark the session as ended (logout, deleted account) and drop the user's cached data. */
export function forgetSignedInUser(queryClient: QueryClient): void {
  queryClient.setQueryData(meQueryKey, null)
  // Drop every other cached response so the next user never sees the previous user's data.
  // The `me` query is kept (not removed) so mounted observers see the change to `null`.
  const meQueryHash = hashKey(meQueryKey)
  queryClient.removeQueries({ predicate: (query) => query.queryHash !== meQueryHash })
}
