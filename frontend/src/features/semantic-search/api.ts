import { useMutation, useQueryClient } from '@tanstack/react-query'

import { aiStatusQueryKey } from '@/features/ai/api'
import { useLanguage } from '@/i18n/language-context'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type SemanticSearchResult = components['schemas']['SemanticSearchRead']

/** Searches in the person's own words. Each search counts as one AI use. */
export function useSemanticSearch() {
  const { language } = useLanguage()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (query: string) =>
      unwrap(apiClient.POST('/api/v1/semantic-search', { body: { query, language } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiStatusQueryKey }),
  })
}

/** Has the AI read a few attached receipts, so that their text can be found. */
export function useReadOlderReceipts() {
  const { language } = useLanguage()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(apiClient.POST('/api/v1/semantic-search/receipt-readings', { body: { language } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiStatusQueryKey }),
  })
}
