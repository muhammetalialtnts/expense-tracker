import { useMutation, useQueryClient } from '@tanstack/react-query'

import { aiStatusQueryKey } from '@/features/ai/api'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type AssistantQuestion = components['schemas']['AssistantMessageCreate']

export function useAskAssistant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: AssistantQuestion) =>
      unwrap(apiClient.POST('/api/v1/assistant/messages', { body })),
    // A question counts as one use, shown in Settings.
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiStatusQueryKey }),
  })
}
