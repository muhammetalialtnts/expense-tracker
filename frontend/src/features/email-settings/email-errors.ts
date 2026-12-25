import type { Messages } from '@/i18n/messages'
import { ApiError, NETWORK_ERROR_CODE } from '@/lib/api-client'

export function emailErrorText(error: unknown, { emailSettings }: Messages): string {
  const { errors } = emailSettings
  if (!(error instanceof ApiError)) return errors.failed
  switch (error.code) {
    case 'RATE_LIMITED':
      return errors.rateLimited
    case 'EMAIL_UNAVAILABLE':
      return errors.unavailable
    case 'EMAIL_FAILED':
      return errors.notSent
    case 'CONFIRMATION_INVALID':
    case 'UNSUBSCRIBE_LINK_INVALID':
      return errors.badLink
    case NETWORK_ERROR_CODE:
      return errors.offline
    default:
      return errors.failed
  }
}
