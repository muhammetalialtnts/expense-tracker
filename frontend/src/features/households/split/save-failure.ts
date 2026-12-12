import { currentMessages } from '@/i18n/current'

import { householdErrorMessage, isHouseholdError } from '../household-errors'
import type { SaveOutcome } from './split-save'

type FailedSave = Extract<SaveOutcome, { ok: false }>

/**
 * Says what state a failed save left things in, when the split was involved. Returns `null` for
 * a failure of the transaction alone (nothing changed), which the form reports as it always did.
 */
export function describeSplitFailure(failure: FailedSave): string | null {
  const text = currentMessages().households.split.failures
  const reason = householdErrorMessage(failure.error)
  switch (failure.step) {
    case 'save_split':
      if (failure.isNew) return text.createdNotSplit(reason)
      return failure.splitLeftover === 'equal'
        ? text.updatedNowEqual(reason)
        : text.updatedNotSplit(reason)
    case 'update':
      if (failure.splitLeftover === 'removed') return text.removedNotUpdated(reason)
      return failure.splitLeftover === 'equal' ? text.notUpdatedNowEqual(reason) : null
    case 'make_equal':
      return text.nothingChanged(reason)
    case 'remove_split':
      return text.removeFailed(reason)
    case 'create':
      return null
  }
}

/** The sentence for a failed save when the household has one, else `null`. */
export function splitFailureMessage(failure: FailedSave): string | null {
  const message = describeSplitFailure(failure)
  if (message) return message
  return isHouseholdError(failure.error) ? householdErrorMessage(failure.error) : null
}
