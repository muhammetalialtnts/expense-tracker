import { toServerFormErrors } from '@/features/auth/form-errors'
import { ApiError } from '@/lib/api-client'

export const RecurringErrorCode = {
  invalid: 'INVALID_RECURRING_PAYMENT',
  notActive: 'RECURRING_PAYMENT_NOT_ACTIVE',
  notPaused: 'RECURRING_PAYMENT_NOT_PAUSED',
  alreadyPosted: 'OCCURRENCE_ALREADY_POSTED',
} as const

/** The `409`s mean the page was out of date; the list refreshes itself after them. */
const MESSAGES: Record<string, string> = {
  [RecurringErrorCode.notActive]:
    'This payment is no longer active, so it can’t be paid or paused. The list has been refreshed.',
  [RecurringErrorCode.notPaused]:
    'This payment isn’t paused any more, so it can’t be resumed. The list has been refreshed.',
  [RecurringErrorCode.alreadyPosted]:
    'This due date has already been paid, perhaps automatically. The list has been refreshed.',
}

/**
 * One sentence for a failed recurring-payment action. `INVALID_RECURRING_PAYMENT` carries the API's
 * own explanation (e.g. a category of the wrong kind); anything else falls back to the shared
 * form messages (network error, …).
 */
export function recurringErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const message = MESSAGES[error.code]
    if (message) return message
    if (error.code === RecurringErrorCode.invalid) return error.message
  }
  return toServerFormErrors(error, []).form ?? ''
}
