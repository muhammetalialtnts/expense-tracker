import { aiErrorText } from '@/features/ai/ai-errors'
import type { Messages } from '@/i18n/messages'
import { ApiError } from '@/lib/api-client'

/** What to tell the user when a suggestion could not be made. */
export function suggestionErrorText(error: unknown, messages: Messages): string {
  const { errors } = messages.entrySuggestions
  if (error instanceof ApiError) {
    if (error.code === 'NOT_A_RECEIPT') return errors.notAReceipt
    if (error.code === 'NOT_AN_ENTRY') return errors.notAnEntry
    const receiptErrors: Record<string, string | undefined> = messages.receipts.errors
    const receiptText = receiptErrors[error.code]
    if (receiptText) return receiptText
  }
  return aiErrorText(error, messages)
}
