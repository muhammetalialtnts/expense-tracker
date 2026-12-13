import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import type { TransactionType } from '@/features/transactions/api'
import type { TransactionFormValues } from '@/features/transactions/transaction-form'
import { minorUnitsToDecimalString } from '@/lib/money'

import type { EntrySuggestion } from './api'

/** The form fields a suggestion can fill in. */
export type FillableField = keyof Pick<
  TransactionFormValues,
  'type' | 'account_id' | 'category_id' | 'amount' | 'occurred_on' | 'payee' | 'note'
>

export interface FillState {
  values: TransactionFormValues
  /** Fields the person has touched. */
  dirty: Readonly<Partial<Record<FillableField, boolean>>>
  /** An existing transaction is being edited: what it already has is never replaced. */
  isEditing: boolean
}

/** The receipt's amount is in another currency than the account's, so it was not filled in. */
export interface CurrencyMismatch {
  suggestionCurrency: string
  accountCurrency: string
}

export interface FillPlan {
  /** What to put into the form. */
  values: Partial<Pick<TransactionFormValues, FillableField | 'to_account_id'>>
  filled: FillableField[]
  currencyMismatch: CurrencyMismatch | null
}

/**
 * What a suggestion changes in the form. Only empty fields, and on a new transaction the ones the
 * person has not touched, are filled: nothing they typed is replaced. The amount is filled only
 * when the account has the suggestion's currency, because the currency comes from the account.
 */
export function planFill(
  suggestion: EntrySuggestion,
  state: FillState,
  accounts: readonly Account[],
  categories: readonly Category[],
): FillPlan {
  const { values, dirty, isEditing } = state
  const canFill = (field: FillableField) =>
    values[field] === '' || (!isEditing && dirty[field] !== true)
  const plan: FillPlan = { values: {}, filled: [], currencyMismatch: null }
  const fill = <Field extends FillableField>(field: Field, value: TransactionFormValues[Field]) => {
    plan.values[field] = value
    plan.filled.push(field)
  }

  let type: TransactionType = values.type
  const canChangeType =
    suggestion.type !== null &&
    suggestion.type !== type &&
    canFill('type') &&
    canFill('category_id') &&
    type !== 'transfer'
  if (suggestion.type !== null && canChangeType) {
    type = suggestion.type
    fill('type', suggestion.type)
    // Expense and income have different categories.
    plan.values.category_id = ''
    plan.values.to_account_id = ''
  }

  const account = accounts.find(
    (candidate) => candidate.id === suggestion.account_id && !candidate.is_archived,
  )
  if (account && canFill('account_id')) fill('account_id', account.id)
  const accountId = plan.values.account_id ?? values.account_id

  const category = categories.find((candidate) => candidate.id === suggestion.category_id)
  const isCategoryFree = plan.values.category_id === '' || canFill('category_id')
  if (category?.kind === type && isCategoryFree) fill('category_id', category.id)

  fillAmount(
    suggestion,
    accounts.find((candidate) => candidate.id === accountId),
    canFill,
    plan,
  )

  if (suggestion.occurred_on !== null && canFill('occurred_on')) {
    fill('occurred_on', suggestion.occurred_on)
  }
  if (suggestion.payee !== null && canFill('payee')) fill('payee', suggestion.payee)
  if (suggestion.note !== null && canFill('note')) fill('note', suggestion.note)
  return plan
}

function fillAmount(
  suggestion: EntrySuggestion,
  account: Account | undefined,
  canFill: (field: FillableField) => boolean,
  plan: FillPlan,
): void {
  if (suggestion.amount_minor === null || suggestion.currency === null) return
  if (!account || !canFill('amount')) return
  if (account.currency !== suggestion.currency) {
    plan.currencyMismatch = {
      suggestionCurrency: suggestion.currency,
      accountCurrency: account.currency,
    }
    return
  }
  plan.values.amount = minorUnitsToDecimalString(suggestion.amount_minor, account.currency)
  plan.filled.push('amount')
}
