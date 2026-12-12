import { toServerFormErrors } from '@/features/auth/form-errors'
import { currentMessages } from '@/i18n/current'
import { ApiError } from '@/lib/api-client'

/** One sentence for a failed receipt action, in plain words. */
export function receiptErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const known: Record<string, string | undefined> = currentMessages().receipts.errors
    const message = known[error.code]
    if (message) return message
  }
  return toServerFormErrors(error, []).form ?? currentMessages().common.errors.generic
}
