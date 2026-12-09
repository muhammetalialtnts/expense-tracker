import { useMutation, useQueryClient } from '@tanstack/react-query'

import { forgetSignedInUser, meQueryKey } from '@/features/auth/api'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type ProfileUpdate = components['schemas']['UserUpdate']
export type PasswordChange = components['schemas']['PasswordChange']
export type AccountDelete = components['schemas']['AccountDelete']

/** `PATCH /me`: only the fields sent change. The header reads the updated user from `me`. */
export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ProfileUpdate) => unwrap(apiClient.PATCH('/api/v1/me', { body })),
    onSuccess: (user) => {
      queryClient.setQueryData(meQueryKey, user)
    },
  })
}

/** Keeps this session; the backend signs out every other device. */
export function useChangePassword() {
  return useMutation({
    mutationFn: (body: PasswordChange) => unwrap(apiClient.POST('/api/v1/me/password', { body })),
  })
}

/** Deletes the account and its data; the backend also clears the session cookie. */
export function useDeleteAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: AccountDelete) => unwrap(apiClient.DELETE('/api/v1/me', { body })),
    onSuccess: () => {
      forgetSignedInUser(queryClient)
    },
  })
}
