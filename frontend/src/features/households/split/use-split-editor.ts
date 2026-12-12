import { useState } from 'react'

import type { TransactionType } from '@/features/transactions/api'

import { useHousehold, useHouseholds } from '../api'
import { type Split, useSplit } from '../split-api'
import {
  chosenHouseholdId,
  draftFromSplit,
  EMPTY_DRAFT,
  resolveSplit,
  type ResolvedSplit,
  type SplitDraft,
} from './split-draft'
import type { SplitIntent } from './split-save'

interface SplitEditorInput {
  /** The transaction being edited, or `null` while adding one. */
  transactionId: string | null
  type: TransactionType
  /** The amount typed in the form, or `null` while it is empty or invalid. */
  amountMinor: number | null
  currency: string
  /** What members will see by default: the category's name, never the payee or note. */
  categoryName: string
}

export type SplitLoadState = 'ready' | 'loading' | 'failed'

export interface SplitEditor {
  /** Whether the section shows at all. */
  isVisible: boolean
  draft: SplitDraft
  resolved: ResolvedSplit
  householdIds: readonly string[]
  householdNames: ReadonlyMap<string, string>
  /** Where the split is read from: the existing split and the household's members. */
  splitLoad: SplitLoadState
  householdsLoad: SplitLoadState
  membersLoad: SplitLoadState
  chosenHouseholdId: string | null
  /** The saved split's people: someone who left may stay in it. */
  existingMemberIds: ReadonlySet<string>
  /** How the transaction is split now (`null`: not split, or not loaded). */
  existingSplit: Split | null
  /** What a save should do with the split. */
  intent: SplitIntent
  /** True while the form has a split that cannot be saved yet. */
  hasProblems: boolean
  /** True while something the section needs is still loading: saving would be premature. */
  isBusy: boolean
  /** Problems are shown only after a failed save, so a fresh form is not full of warnings. */
  hasTriedToSave: boolean
  markTriedToSave: () => void
  change: (changes: Partial<SplitDraft>) => void
  retry: () => void
}

function loadState(query: { isPending: boolean; isError: boolean; fetchStatus: string }) {
  if (query.isError) return 'failed'
  return query.isPending && query.fetchStatus !== 'idle' ? 'loading' : 'ready'
}

const NO_IDS: ReadonlySet<string> = new Set()

/**
 * Everything the split section needs: what exists, what the person chose, what it means and
 * what a save should do. The section itself only draws it.
 */
export function useSplitEditor(input: SplitEditorInput): SplitEditor {
  const { transactionId, type, amountMinor, currency, categoryName } = input
  const households = useHouseholds()
  const split = useSplit(transactionId)
  const [userDraft, setUserDraft] = useState<SplitDraft | null>(null)
  const [hasTriedToSave, setHasTriedToSave] = useState(false)

  const existing = split.data ?? null
  const draft = userDraft ?? (existing ? draftFromSplit(existing) : EMPTY_DRAFT)
  const householdIds = households.data?.map((household) => household.id) ?? []
  const householdId = chosenHouseholdId(draft, householdIds)
  const detail = useHousehold(draft.isOn ? householdId : null)

  const existingMemberIds =
    existing?.household_id === householdId
      ? new Set(existing.shares.map((share) => share.member_id))
      : NO_IDS
  const resolved = resolveSplit(draft, {
    members: detail.data?.members ?? [],
    existingMemberIds,
    amountMinor,
    currency,
    categoryName,
    householdId,
  })

  const splitLoad = loadState(split)
  const isExpense = type === 'expense'
  const isVisible =
    isExpense && (existing !== null || householdIds.length > 0 || splitLoad === 'failed')

  const intent = pickIntent(isVisible, splitLoad, draft, resolved)
  return {
    isVisible,
    draft,
    resolved,
    householdIds,
    householdNames: new Map(households.data?.map((household) => [household.id, household.name])),
    splitLoad,
    householdsLoad: loadState(households),
    membersLoad: loadState(detail),
    chosenHouseholdId: householdId,
    existingMemberIds,
    existingSplit: existing,
    intent,
    hasProblems: isVisible && splitLoad === 'ready' && draft.isOn && resolved.body === null,
    isBusy:
      isVisible &&
      (splitLoad === 'loading' || (draft.isOn && detail.isPending && householdId !== null)),
    hasTriedToSave,
    markTriedToSave: () => {
      setHasTriedToSave(true)
    },
    change: (changes) => {
      setUserDraft({ ...draft, ...changes })
    },
    retry: () => {
      void split.refetch()
      void households.refetch()
      void detail.refetch()
    },
  }
}

function pickIntent(
  isVisible: boolean,
  splitLoad: SplitLoadState,
  draft: SplitDraft,
  resolved: ResolvedSplit,
): SplitIntent {
  // A split that could not be loaded must not be changed or removed by a blind save.
  if (!isVisible || splitLoad !== 'ready') return { kind: 'untouched' }
  if (!draft.isOn) return { kind: 'off' }
  // The form refuses to save while the split is incomplete; never turn that into a removal.
  return resolved.body === null ? { kind: 'untouched' } : { kind: 'on', body: resolved.body }
}
