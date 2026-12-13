import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'
import { statsQueryKey } from '@/lib/stats-query-key'

export type Account = components['schemas']['AccountRead']
export type AccountCreate = components['schemas']['AccountCreate']
export type AccountUpdate = components['schemas']['AccountUpdate']
export type AccountType = components['schemas']['AccountType']

export const accountsQueryKey = ['accounts'] as const

/** The API's largest page. People have a handful of accounts, so one page shows them all. */
export const ACCOUNTS_PAGE_SIZE = 100

/** Active accounts, plus archived ones (listed after them) when `includeArchived` is set. */
export function useAccounts(includeArchived: boolean) {
  return useQuery({
    queryKey: [...accountsQueryKey, { includeArchived }],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/accounts', {
          params: { query: { include_archived: includeArchived, page_size: ACCOUNTS_PAGE_SIZE } },
        }),
      ),
  })
}

export function useCreateAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: AccountCreate) => unwrap(apiClient.POST('/api/v1/accounts', { body })),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: accountsQueryKey }),
        queryClient.invalidateQueries({ queryKey: statsQueryKey }),
      ]),
  })
}

interface UpdateAccountArgs {
  id: string
  body: AccountUpdate
}

/** `PATCH /accounts/{id}`: only the fields sent change (also used to archive and unarchive). */
export function useUpdateAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: UpdateAccountArgs) =>
      unwrap(
        apiClient.PATCH('/api/v1/accounts/{account_id}', {
          params: { path: { account_id: id } },
          body,
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: accountsQueryKey }),
        queryClient.invalidateQueries({ queryKey: statsQueryKey }),
      ]),
  })
}
