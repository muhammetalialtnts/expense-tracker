import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

import { householdsQueryKey, splitsQueryKey } from './query-keys'

export type Household = components['schemas']['HouseholdRead']
export type HouseholdDetail = components['schemas']['HouseholdDetail']
export type Member = components['schemas']['MemberRead']
export type Invite = components['schemas']['InviteRead']
export type InviteCreated = components['schemas']['InviteCreated']
export type InvitePreview = components['schemas']['InvitePreview']

/** The API's largest page. A person is in at most 20 households and a household has 20 invites. */
const PAGE_SIZE = 100

const householdListKey = [...householdsQueryKey, 'list'] as const

export function useHouseholds() {
  return useQuery({
    queryKey: householdListKey,
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/households', { params: { query: { page_size: PAGE_SIZE } } }),
      )
      return page.data
    },
  })
}

/** One household with all its members. `null` waits: nothing is asked until there is an id. */
export function useHousehold(householdId: string | null) {
  return useQuery({
    queryKey: [...householdsQueryKey, householdId, 'detail'],
    enabled: householdId !== null,
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/households/{household_id}', {
          params: { path: { household_id: householdId ?? '' } },
        }),
      ),
  })
}

/** Members, expenses, balances, settlements and splits all change together. */
export function useInvalidateHouseholds() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: householdsQueryKey }),
      queryClient.invalidateQueries({ queryKey: splitsQueryKey }),
    ])
}

export function useCreateHousehold() {
  const invalidate = useInvalidateHouseholds()
  return useMutation({
    mutationFn: (name: string) => unwrap(apiClient.POST('/api/v1/households', { body: { name } })),
    onSuccess: invalidate,
  })
}

interface RenameArgs {
  householdId: string
  name: string
}

export function useRenameHousehold() {
  const invalidate = useInvalidateHouseholds()
  return useMutation({
    mutationFn: ({ householdId, name }: RenameArgs) =>
      unwrap(
        apiClient.PATCH('/api/v1/households/{household_id}', {
          params: { path: { household_id: householdId } },
          body: { name },
        }),
      ),
    onSuccess: invalidate,
  })
}

/**
 * Leave a household. Its own data is marked as old but not asked for again: it is still on screen
 * until the caller moves to another page, and the server would answer "not found".
 */
export function useLeaveHousehold() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (householdId: string) =>
      unwrap(
        apiClient.POST('/api/v1/households/{household_id}/leave', {
          params: { path: { household_id: householdId } },
        }),
      ),
    onSuccess: (_, householdId) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: householdListKey }),
        queryClient.invalidateQueries({ queryKey: splitsQueryKey }),
        queryClient.invalidateQueries({
          queryKey: [...householdsQueryKey, householdId],
          refetchType: 'none',
        }),
      ]),
  })
}

export function useInvites(householdId: string) {
  return useQuery({
    queryKey: [...householdsQueryKey, householdId, 'invites'],
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/households/{household_id}/invites', {
          params: { path: { household_id: householdId }, query: { page_size: PAGE_SIZE } },
        }),
      )
      return page.data
    },
  })
}

export function useCreateInvite(householdId: string) {
  const invalidate = useInvalidateHouseholds()
  return useMutation({
    mutationFn: () =>
      unwrap(
        apiClient.POST('/api/v1/households/{household_id}/invites', {
          params: { path: { household_id: householdId } },
        }),
      ),
    onSuccess: invalidate,
  })
}

export function useRevokeInvite(householdId: string) {
  const invalidate = useInvalidateHouseholds()
  return useMutation({
    mutationFn: (inviteId: string) =>
      unwrap(
        apiClient.DELETE('/api/v1/households/{household_id}/invites/{invite_id}', {
          params: { path: { household_id: householdId, invite_id: inviteId } },
        }),
      ),
    onSuccess: invalidate,
  })
}

/**
 * What an invite link is for. The server limits how often a person may look (it counts previews
 * and joins together), so this asks once per link: no refetch on focus or reconnect, and no
 * retries, which `retry: false` guarantees for every kind of failure.
 */
export function useInvitePreview(token: string | null) {
  return useQuery({
    queryKey: ['household-invite-preview', token],
    enabled: token !== null,
    queryFn: () =>
      unwrap(apiClient.POST('/api/v1/household-invites/preview', { body: { token: token ?? '' } })),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
  })
}

export function useAcceptInvite() {
  const invalidate = useInvalidateHouseholds()
  return useMutation({
    mutationFn: (token: string) =>
      unwrap(apiClient.POST('/api/v1/household-invites/accept', { body: { token } })),
    onSuccess: invalidate,
  })
}
