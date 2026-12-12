import type { Messages } from '@/i18n/messages'
import { ApiError } from '@/lib/api-client'

/** What to tell the user when an AI request failed. Anything unknown gets the general text. */
export function aiErrorText(error: unknown, messages: Messages): string {
  const { errors } = messages.ai
  switch (error instanceof ApiError ? error.code : null) {
    case 'AI_LIMIT_REACHED':
      return errors.limitReached
    case 'AI_BUSY':
      return errors.busy
    case 'AI_DISABLED':
      return errors.disabled
    case 'AI_UNAVAILABLE':
      return errors.unavailable
    case 'AI_FAILED':
      return errors.failed
    default:
      return messages.common.errors.generic
  }
}
