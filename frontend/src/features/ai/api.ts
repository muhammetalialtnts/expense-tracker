import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { emailSettingsQueryKey } from '@/features/email-settings/api'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type AiStatus = components['schemas']['AiStatusRead']

export const aiStatusQueryKey = ['ai', 'status'] as const

export function useAiStatus() {
  return useQuery({
    queryKey: aiStatusQueryKey,
    queryFn: () => unwrap(apiClient.GET('/api/v1/ai/status')),
  })
}

/** Whether to show AI features: the server has them and this person turned them on. */
export function useIsAiOn(): boolean {
  const { data } = useAiStatus()
  return data !== undefined && data.is_available && data.is_enabled
}

export function useSetAiEnabled() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (isEnabled: boolean) =>
      unwrap(apiClient.PUT('/api/v1/ai/status', { body: { is_enabled: isEnabled } })),
    onSuccess: (status) => {
      queryClient.setQueryData(aiStatusQueryKey, status)
      // Turning AI off also stops its explanations in the emails.
      return queryClient.invalidateQueries({ queryKey: emailSettingsQueryKey })
    },
  })
}
