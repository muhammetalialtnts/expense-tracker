import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { aiStatusQueryKey } from '@/features/ai/api'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type MonthlySummary = components['schemas']['MonthlySummaryRead']
type SummaryKey = components['schemas']['MonthlySummaryCreate']

const summaryQueryKey = ({ month, language }: SummaryKey) =>
  ['ai', 'monthly-summary', month, language] as const

/** The summary written earlier, or null. Reading it asks no AI. */
export function useMonthlySummary(key: SummaryKey) {
  return useQuery({
    queryKey: summaryQueryKey(key),
    queryFn: () =>
      unwrap(apiClient.GET('/api/v1/assistant/monthly-summaries', { params: { query: key } })),
  })
}

export function useWriteMonthlySummary() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (key: SummaryKey) =>
      unwrap(apiClient.POST('/api/v1/assistant/monthly-summaries', { body: key })),
    onSuccess: (summary, key) => {
      queryClient.setQueryData(summaryQueryKey(key), summary)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiStatusQueryKey }),
  })
}
