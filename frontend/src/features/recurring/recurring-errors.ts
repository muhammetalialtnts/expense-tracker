import { toServerFormErrors } from '@/features/auth/form-errors'
import { ApiError } from '@/lib/api-client'
import { currentMessages } from '@/i18n/current'

export const RecurringErrorCode = {
  invalid: 'INVALID_RECURRING_PAYMENT',
  notActive: 'RECURRING_PAYMENT_NOT_ACTIVE',
  notPaused: 'RECURRING_PAYMENT_NOT_PAUSED',
  alreadyPosted: 'OCCURRENCE_ALREADY_POSTED',
  notLast: 'NOT_LAST_RECURRING_PAYMENT',
} as const

/** The `409`s mean the page was out of date; the list refreshes itself after them. */
function conflictMessage(code: string): string | undefined {
  const { errors } = currentMessages().recurring
  const messages: Record<string, string> = {
    [RecurringErrorCode.notActive]: errors.notActive,
    [RecurringErrorCode.notPaused]: errors.notPaused,
    [RecurringErrorCode.alreadyPosted]: errors.alreadyPosted,
    [RecurringErrorCode.notLast]: errors.notLast,
  }
  return messages[code]
}

/**
 * One sentence for a failed recurring-payment action. `INVALID_RECURRING_PAYMENT` carries the API's
 * own explanation (e.g. a category of the wrong kind); anything else falls back to the shared
 * form messages (network error, …).
 */
export function recurringErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const message = conflictMessage(error.code)
    if (message) return message
    if (error.code === RecurringErrorCode.invalid) return error.message
  }
  return toServerFormErrors(error, []).form ?? ''
}
