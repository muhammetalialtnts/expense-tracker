import type { Transaction, TransactionCreate, TransactionUpdate } from '@/features/transactions/api'

import type { Split, SplitWrite } from '../split-api'

/** The four calls a save can make. Passed in so the order can be tested without a server. */
export interface SplitSaveOperations {
  createTransaction: (body: TransactionCreate) => Promise<Transaction>
  updateTransaction: (id: string, body: TransactionUpdate) => Promise<Transaction>
  saveSplit: (transactionId: string, body: SplitWrite) => Promise<unknown>
  removeSplit: (transactionId: string) => Promise<unknown>
}

/** What the person wants done with the split. */
export type SplitIntent =
  /** The split could not be loaded, or the form has no split section: leave it alone. */
  { kind: 'untouched' } | { kind: 'off' } | { kind: 'on'; body: SplitWrite }

export interface SaveRequest {
  /** The transaction being edited, or `null` to add one. */
  transaction: Transaction | null
  /** Used when adding. */
  createBody: TransactionCreate
  /** Used when editing: only what changed. */
  changes: TransactionUpdate
  /** How the transaction is split now. `null`: it is not split. */
  existingSplit: Split | null
  intent: SplitIntent
}

export type SaveStep = 'create' | 'update' | 'remove_split' | 'save_split'

export type SaveOutcome =
  | { ok: true; transaction: Transaction }
  | {
      ok: false
      step: SaveStep
      error: unknown
      /** The transaction as it is now, if this save created or changed it; otherwise `null`. */
      transaction: Transaction | null
      isNew: boolean
      /** The old split was removed before the failure. */
      splitRemoved: boolean
    }

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id))
}

/** Whether saving `body` would leave `split` as it is (amounts aside: the server keeps those). */
export function isSameSplit(split: Split, body: SplitWrite): boolean {
  if (
    split.household_id !== body.household_id ||
    split.description !== body.description ||
    split.split_mode !== body.split_mode
  ) {
    return false
  }
  const shareIds = split.shares.map((share) => share.member_id)
  if (body.split_mode === 'equal') return sameIds(shareIds, body.member_ids ?? [])
  const shares = body.shares ?? []
  return (
    sameIds(
      shareIds,
      shares.map((share) => share.member_id),
    ) &&
    shares.every((share) =>
      split.shares.some(
        (existing) =>
          existing.member_id === share.member_id && existing.amount_minor === share.amount_minor,
      ),
    )
  )
}

/**
 * An exact split cannot follow a new amount, so it has to go before the amount changes. A person
 * turning the split off removes it first too: then nothing can hold the change back.
 */
function mustRemoveBeforeUpdate(request: SaveRequest): boolean {
  const { existingSplit, intent, changes } = request
  if (existingSplit === null || intent.kind === 'untouched') return false
  if (intent.kind === 'off') return true
  return changes.amount_minor !== undefined && existingSplit.split_mode === 'exact'
}

function needsSplitCall(request: SaveRequest, splitRemoved: boolean): boolean {
  const { existingSplit, intent } = request
  if (intent.kind !== 'on') return false
  return existingSplit === null || splitRemoved || !isSameSplit(existingSplit, intent.body)
}

/**
 * Save a transaction and its split in the one order that works:
 *  - adding: create the transaction, then split it. If only the split fails, the transaction
 *    exists and comes back in the outcome, so the caller can carry on editing it instead of
 *    creating it a second time;
 *  - editing: remove a split that cannot survive the change, change the transaction, then
 *    (re)split. An equal split follows a new amount by itself.
 * Every failure says how far it got.
 */
export async function saveTransactionWithSplit(
  request: SaveRequest,
  operations: SplitSaveOperations,
): Promise<SaveOutcome> {
  const isNew = request.transaction === null
  let transaction = request.transaction
  let hasSavedTransaction = false
  let splitRemoved = false

  const fail = (step: SaveStep, error: unknown): SaveOutcome => ({
    ok: false,
    step,
    error,
    transaction: hasSavedTransaction ? transaction : null,
    isNew,
    splitRemoved,
  })

  if (transaction === null) {
    try {
      transaction = await operations.createTransaction(request.createBody)
      hasSavedTransaction = true
    } catch (error) {
      return fail('create', error)
    }
  } else {
    const { id } = transaction
    if (mustRemoveBeforeUpdate(request)) {
      try {
        await operations.removeSplit(id)
        splitRemoved = true
      } catch (error) {
        return fail('remove_split', error)
      }
    }
    if (Object.keys(request.changes).length > 0) {
      try {
        transaction = await operations.updateTransaction(id, request.changes)
        hasSavedTransaction = true
      } catch (error) {
        return fail('update', error)
      }
    }
  }

  if (request.intent.kind === 'on' && needsSplitCall(request, splitRemoved)) {
    try {
      await operations.saveSplit(transaction.id, request.intent.body)
    } catch (error) {
      return fail('save_split', error)
    }
  }
  return { ok: true, transaction }
}
