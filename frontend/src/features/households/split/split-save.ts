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

export type SaveStep = 'create' | 'update' | 'make_equal' | 'remove_split' | 'save_split'

/** What a failed save left of the split that was there: as it was, gone, or shared equally. */
export type SplitLeftover = 'unchanged' | 'removed' | 'equal'

export type SaveOutcome =
  | { ok: true; transaction: Transaction }
  | {
      ok: false
      step: SaveStep
      error: unknown
      /** The transaction as it is now, if this save created or changed it; otherwise `null`. */
      transaction: Transaction | null
      isNew: boolean
      splitLeftover: SplitLeftover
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
 * An exact split cannot follow a new amount, but an equal one can, so an exact split is shared
 * equally while the amount changes. Removing it instead would lose people who have left: the
 * server keeps them in a split they are in, but never adds them to a new one.
 */
function mustMakeEqualFirst(request: SaveRequest): boolean {
  const { existingSplit, intent, changes } = request
  return (
    intent.kind === 'on' &&
    existingSplit?.split_mode === 'exact' &&
    changes.amount_minor !== undefined
  )
}

function needsSplitCall(request: SaveRequest, leftover: SplitLeftover): boolean {
  const { existingSplit, intent } = request
  if (intent.kind !== 'on') return false
  return (
    existingSplit === null || leftover !== 'unchanged' || !isSameSplit(existingSplit, intent.body)
  )
}

function splitBase(split: Split) {
  return { household_id: split.household_id, description: split.description }
}

function asEqualSplit(split: Split): SplitWrite {
  return {
    ...splitBase(split),
    split_mode: 'equal',
    member_ids: split.shares.map((share) => share.member_id),
  }
}

function asSavedSplit(split: Split): SplitWrite {
  if (split.split_mode === 'equal') return asEqualSplit(split)
  return {
    ...splitBase(split),
    split_mode: 'exact',
    shares: split.shares.map(({ member_id, amount_minor }) => ({ member_id, amount_minor })),
  }
}

type PrepareOutcome =
  { ok: true; leftover: SplitLeftover } | { ok: false; step: SaveStep; error: unknown }

/**
 * Get the saved split out of the way of the change. Someone turning the split off removes it
 * first too: then nothing can hold the change back.
 */
async function prepareSplit(
  request: SaveRequest,
  transactionId: string,
  operations: SplitSaveOperations,
): Promise<PrepareOutcome> {
  const { existingSplit, intent } = request
  if (existingSplit !== null && intent.kind === 'off') {
    try {
      await operations.removeSplit(transactionId)
      return { ok: true, leftover: 'removed' }
    } catch (error) {
      return { ok: false, step: 'remove_split', error }
    }
  }
  if (existingSplit !== null && mustMakeEqualFirst(request)) {
    try {
      await operations.saveSplit(transactionId, asEqualSplit(existingSplit))
      return { ok: true, leftover: 'equal' }
    } catch (error) {
      return { ok: false, step: 'make_equal', error }
    }
  }
  return { ok: true, leftover: 'unchanged' }
}

/** The change failed after the split was made equal: put the shares back. */
async function restoreSplit(
  split: Split,
  transactionId: string,
  operations: SplitSaveOperations,
): Promise<SplitLeftover> {
  try {
    await operations.saveSplit(transactionId, asSavedSplit(split))
    return 'unchanged'
  } catch {
    // Reported, not hidden: the failure message says the expense is now shared equally.
    return 'equal'
  }
}

/**
 * Save a transaction and its split in the one order that works:
 *  - adding: create the transaction, then split it. If only the split fails, the transaction
 *    exists and comes back in the outcome, so the caller can carry on editing it instead of
 *    creating it a second time;
 *  - editing: make an exact split equal if the amount changes, change the transaction, then
 *    save the split that was asked for. An equal split follows a new amount by itself.
 * Every failure says how far it got.
 */
export async function saveTransactionWithSplit(
  request: SaveRequest,
  operations: SplitSaveOperations,
): Promise<SaveOutcome> {
  const isNew = request.transaction === null
  let transaction = request.transaction
  let hasSavedTransaction = false
  let splitLeftover: SplitLeftover = 'unchanged'

  const fail = (step: SaveStep, error: unknown): SaveOutcome => ({
    ok: false,
    step,
    error,
    transaction: hasSavedTransaction ? transaction : null,
    isNew,
    splitLeftover,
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
    const prepared = await prepareSplit(request, id, operations)
    if (!prepared.ok) return fail(prepared.step, prepared.error)
    splitLeftover = prepared.leftover
    if (Object.keys(request.changes).length > 0) {
      try {
        transaction = await operations.updateTransaction(id, request.changes)
        hasSavedTransaction = true
      } catch (error) {
        if (splitLeftover === 'equal' && request.existingSplit !== null) {
          splitLeftover = await restoreSplit(request.existingSplit, id, operations)
        }
        return fail('update', error)
      }
    }
  }

  if (request.intent.kind === 'on' && needsSplitCall(request, splitLeftover)) {
    try {
      await operations.saveSplit(transaction.id, request.intent.body)
    } catch (error) {
      return fail('save_split', error)
    }
  }
  return { ok: true, transaction }
}
