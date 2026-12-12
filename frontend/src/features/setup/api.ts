import { useMutation, useQueryClient } from '@tanstack/react-query'

import { meQueryKey } from '@/features/auth/api'
import { apiClient, unwrap } from '@/lib/api-client'

/** `POST /me/setup-complete`: the setup is finished or skipped, and never shows again. */
export function useCompleteSetup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(apiClient.POST('/api/v1/me/setup-complete')),
    onSuccess: (user) => {
      queryClient.setQueryData(meQueryKey, user)
    },
  })
}
