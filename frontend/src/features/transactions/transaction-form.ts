import { z } from 'zod'

import type { Account } from '@/features/accounts/api'
import type { Category, CategoryKind } from '@/features/categories/api'
import { MAX_TAGS_PER_TRANSACTION } from '@/features/tags/tag-name'
import { isIsoDate } from '@/lib/dates'
import { minorUnitsToDecimalString, parseAmountInput } from '@/lib/money'

import type { Transaction, TransactionCreate, TransactionType, TransactionUpdate } from './api'
import { getCategoryLabels } from './transaction-display'
import { TRANSACTION_TYPES } from './transaction-filters'

import { currentLocale, currentMessages, localized } from '@/i18n/current'
import { positiveAmountMessage } from '@/lib/amount-messages'

/** Same limits as the backend (`app/models/transaction.py`). */
export const PAYEE_MAX_LENGTH = 100
export const NOTE_MAX_LENGTH = 1000

export const TRANSACTION_FIELDS = [
  'type',
  'account_id',
  'to_account_id',
  'category_id',
  'amount',
  'occurred_on',
  'payee',
  'note',
  'tag_ids',
] as const

const baseSchema = z.object({
  type: z.enum(TRANSACTION_TYPES),
  account_id: z.string().min(
    1,
    localized((m) => m.common.validation.chooseAccount),
  ),
  /** Transfers only; empty otherwise. */
  to_account_id: z.string(),
  /** Expenses and income only; empty for transfers. */
  category_id: z.string(),
  /** As typed, e.g. "12.50". */
  amount: z.string(),
  occurred_on: z.string().refine(
    isIsoDate,
    localized((m) => m.common.validation.chooseDate),
  ),
  payee: z
    .string()
    .trim()
    .max(
      PAYEE_MAX_LENGTH,
      localized((m) => m.common.validation.maxCharacters(PAYEE_MAX_LENGTH)),
    ),
  note: z
    .string()
    .trim()
    .max(
      NOTE_MAX_LENGTH,
      localized((m) => m.common.validation.maxCharacters(NOTE_MAX_LENGTH)),
    ),
  /** Ids of the chosen tags. */
  tag_ids: z.array(z.string()).max(MAX_TAGS_PER_TRANSACTION),
})

export type TransactionFormValues = z.infer<typeof baseSchema>

function amountMessage(currency: string): string {
  return positiveAmountMessage(currency, { whole: '1250', decimal: '12.50' })
}

/**
 * The form schema. The amount's allowed decimals depend on the chosen account's currency, so the
 * schema is built from the accounts.
 */
export function makeTransactionSchema(accounts: readonly Account[]) {
  return baseSchema.superRefine((values, context) => {
    const account = accounts.find((candidate) => candidate.id === values.account_id)
    if (account) {
      const amount = parseAmountInput(values.amount, account.currency)
      if (amount === null || amount <= 0) {
        context.addIssue({
          code: 'custom',
          path: ['amount'],
          message: amountMessage(account.currency),
        })
      }
    }
    if (values.type === 'transfer') {
      if (!values.to_account_id) {
        context.addIssue({
          code: 'custom',
          path: ['to_account_id'],
          message: currentMessages().common.validation.chooseAccount,
        })
      } else if (values.to_account_id === values.account_id) {
        context.addIssue({
          code: 'custom',
          path: ['to_account_id'],
          message: currentMessages().transactions.form.differentAccount,
        })
      }
    } else if (values.type !== 'repayment' && !values.category_id) {
      context.addIssue({
        code: 'custom',
        path: ['category_id'],
        message: currentMessages().common.validation.chooseCategory,
      })
    }
  })
}

export function toTransactionFormValues(
  transaction: Transaction | null,
  defaults: { type: TransactionType; accountId: string; today: string },
): TransactionFormValues {
  if (!transaction) {
    return {
      type: defaults.type,
      account_id: defaults.accountId,
      to_account_id: '',
      category_id: '',
      amount: '',
      occurred_on: defaults.today,
      payee: '',
      note: '',
      tag_ids: [],
    }
  }
  return {
    type: transaction.type,
    account_id: transaction.account_id,
    to_account_id: transaction.to_account_id ?? '',
    category_id: transaction.category_id ?? '',
    amount: minorUnitsToDecimalString(transaction.amount_minor, transaction.currency),
    occurred_on: transaction.occurred_on,
    payee: transaction.payee ?? '',
    note: transaction.note ?? '',
    tag_ids: transaction.tags.map((tag) => tag.id),
  }
}

function amountMinor(values: TransactionFormValues, accounts: readonly Account[]): number {
  const account = accounts.find((candidate) => candidate.id === values.account_id)
  // The schema already checked the amount against this account's currency.
  return account ? (parseAmountInput(values.amount, account.currency) ?? 0) : 0
}

/** Repayments are never created from this form, only edited. */
export function toTransactionCreate(
  values: TransactionFormValues,
  accounts: readonly Account[],
): TransactionCreate {
  const isTransfer = values.type === 'transfer'
  return {
    type: values.type,
    account_id: values.account_id,
    ...(isTransfer ? { to_account_id: values.to_account_id } : { category_id: values.category_id }),
    amount_minor: amountMinor(values, accounts),
    occurred_on: values.occurred_on,
    payee: values.payee || null,
    note: values.note || null,
    tag_ids: values.tag_ids,
  }
}

function hasSameTags(tagIds: readonly string[], transaction: Transaction): boolean {
  const current = new Set(transaction.tags.map((tag) => tag.id))
  return tagIds.length === current.size && tagIds.every((tagId) => current.has(tagId))
}

/** Only what changed. Clearing the payee or note sends `null`. The type is never sent. */
export function toTransactionUpdate(
  values: TransactionFormValues,
  transaction: Transaction,
  accounts: readonly Account[],
): TransactionUpdate {
  const update: TransactionUpdate = {}
  if (values.account_id !== transaction.account_id) update.account_id = values.account_id
  if (transaction.type === 'transfer') {
    if (values.to_account_id !== transaction.to_account_id) {
      update.to_account_id = values.to_account_id
    }
  } else if (transaction.type !== 'repayment' && values.category_id !== transaction.category_id) {
    update.category_id = values.category_id
  }
  const amount = amountMinor(values, accounts)
  if (amount !== transaction.amount_minor) update.amount_minor = amount
  if (values.occurred_on !== transaction.occurred_on) update.occurred_on = values.occurred_on
  const payee = values.payee || null
  if (payee !== transaction.payee) update.payee = payee
  const note = values.note || null
  if (note !== transaction.note) update.note = note
  if (!hasSameTags(values.tag_ids, transaction)) update.tag_ids = values.tag_ids
  return update
}

export interface Option {
  value: string
  label: string
}

/**
 * Accounts a transaction can use: active ones, plus `keepId` (the account an edited transaction
 * already uses, even if archived since).
 */
export function getAccountOptions(accounts: readonly Account[], keepId?: string | null): Option[] {
  return accounts
    .filter((account) => !account.is_archived || account.id === keepId)
    .map((account) => ({ value: account.id, label: `${account.name} (${account.currency})` }))
}

/** Transfer targets: other accounts in the same currency (the API doesn't convert currencies). */
export function getTransferTargetOptions(
  accounts: readonly Account[],
  fromId: string,
  keepId?: string | null,
): Option[] {
  const from = accounts.find((account) => account.id === fromId)
  if (!from) return []
  return getAccountOptions(
    accounts.filter((account) => account.id !== fromId && account.currency === from.currency),
    keepId,
  )
}

/** Categories of the transaction's kind, sorted by label ("Food › Groceries" after "Food"). */
export function getCategoryOptions(categories: readonly Category[], kind: CategoryKind): Option[] {
  const labels = getCategoryLabels(categories)
  return categories
    .filter((category) => category.kind === kind)
    .map((category) => ({ value: category.id, label: labels.get(category.id) ?? category.name }))
    .sort((a, b) => a.label.localeCompare(b.label, currentLocale()))
}
