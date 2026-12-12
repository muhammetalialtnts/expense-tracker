import { toServerFormErrors } from '@/features/auth/form-errors'
import { currentMessages } from '@/i18n/current'
import { ApiError } from '@/lib/api-client'

function knownMessage(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined
  const { households } = currentMessages()
  const known: Record<string, string | undefined> = {
    ...households.errors,
    ...households.split.errors,
  }
  return known[error.code]
}

/** Whether the error is one of the household's own, which have a plain sentence. */
export function isHouseholdError(error: unknown): boolean {
  return knownMessage(error) !== undefined
}

/** One sentence for a failed household action, in the active language and in plain words. */
export function householdErrorMessage(error: unknown): string {
  const message = knownMessage(error)
  if (message) return message
  return toServerFormErrors(error, []).form ?? currentMessages().common.errors.generic
}
