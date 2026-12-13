import { useMutation, useQueryClient } from '@tanstack/react-query'

import { aiStatusQueryKey } from '@/features/ai/api'
import { useLanguage } from '@/i18n/language-context'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type EntrySuggestion = components['schemas']['EntrySuggestionRead']

const OCTET_STREAM = 'application/octet-stream'

/** Every suggestion uses one of today's AI requests, so the counter in Settings is refreshed. */
function useRefreshAiUsage() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: aiStatusQueryKey })
}

/** Reads a receipt (picture or PDF) and suggests the transaction's fields. Saves nothing. */
export function useReadReceipt() {
  const { language } = useLanguage()
  const refreshUsage = useRefreshAiUsage()
  return useMutation({
    mutationFn: (file: File) =>
      unwrap(
        apiClient.POST('/api/v1/entry-suggestions/receipt', {
          params: { query: { language } },
          // The file is the whole request body, like when a receipt is attached to a transaction.
          body: '',
          bodySerializer: () => file,
          headers: { 'Content-Type': file.type || OCTET_STREAM },
        }),
      ),
    onSettled: refreshUsage,
  })
}

/** Turns a sentence such as "450 market dün" into the transaction's fields. Saves nothing. */
export function useSuggestFromText() {
  const { language } = useLanguage()
  const refreshUsage = useRefreshAiUsage()
  return useMutation({
    mutationFn: (text: string) =>
      unwrap(apiClient.POST('/api/v1/entry-suggestions/text', { body: { text, language } })),
    onSettled: refreshUsage,
  })
}
