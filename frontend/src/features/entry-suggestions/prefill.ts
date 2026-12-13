import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import {
  type TransactionFormValues,
  toTransactionFormValues,
} from '@/features/transactions/transaction-form'
import type { Messages } from '@/i18n/messages'

import type { EntrySuggestion } from './api'
import { type FillableField, planFill } from './fill-suggestion'
import { noticeLines } from './suggestion-notice'

/** A new transaction that starts with values the AI suggested. */
export interface Prefill {
  values: Partial<TransactionFormValues>
  filled: readonly FillableField[]
  /** What to tell the person above the form. */
  notice: readonly string[]
}

/** How a new transaction starts after quick entry, or `null` if nothing was found to fill in. */
export function makePrefill(
  suggestion: EntrySuggestion,
  accounts: readonly Account[],
  categories: readonly Category[],
  today: string,
  messages: Messages,
): Prefill | null {
  const active = accounts.filter((account) => !account.is_archived)
  // No account was named: start with one the amount fits into.
  const account =
    active.find((candidate) => candidate.currency === suggestion.currency) ?? active[0]
  const values = toTransactionFormValues(null, {
    type: 'expense',
    accountId: account?.id ?? '',
    today,
  })
  const plan = planFill(suggestion, { values, dirty: {}, isEditing: false }, accounts, categories)
  if (plan.filled.length === 0 && plan.currencyMismatch === null) return null
  return {
    values: { account_id: values.account_id, ...plan.values },
    filled: plan.filled,
    notice: noticeLines(plan, 'text', messages),
  }
}
