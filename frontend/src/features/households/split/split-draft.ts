import { minorUnitsToDecimalString, parseAmountInput } from '@/lib/money'

import type { Member } from '../api'
import type { Split, SplitWrite } from '../split-api'
import { amountLeftToShare, type Share, splitEqually } from '../split-math'

/** Same limit as the backend (`shared_expenses.description`). */
export const DESCRIPTION_MAX_LENGTH = 100

export type SplitMode = SplitWrite['split_mode']

/**
 * What the person has chosen in the transaction form. Anything left as `null` follows a default,
 * so the defaults can change (a new category, a household that loads later) without being
 * overwritten by a stale copy.
 */
export interface SplitDraft {
  isOn: boolean
  /** `null`: the only household, or the first one. */
  householdId: string | null
  /** `null`: the category's name. Never the payee or note: members must not see those. */
  description: string | null
  mode: SplitMode
  /** `null`: every active member. */
  includedIds: readonly string[] | null
  /** What was typed for each person in exact mode, as text. */
  amountInputs: Readonly<Record<string, string>>
}

export const EMPTY_DRAFT: SplitDraft = {
  isOn: false,
  householdId: null,
  description: null,
  mode: 'equal',
  includedIds: null,
  amountInputs: {},
}

/** The draft that shows an existing split: its people, mode, description and shares. */
export function draftFromSplit(split: Split): SplitDraft {
  return {
    isOn: true,
    householdId: split.household_id,
    description: split.description,
    mode: split.split_mode,
    includedIds: split.shares.map((share) => share.member_id),
    amountInputs: Object.fromEntries(
      split.shares.map((share) => [
        share.member_id,
        minorUnitsToDecimalString(share.amount_minor, split.currency),
      ]),
    ),
  }
}

export type SplitProblem =
  | 'no_household'
  | 'no_description'
  | 'no_people'
  | 'no_amount'
  | 'bad_share'
  | 'shares_do_not_add_up'

export interface SplitContext {
  /** Everyone in the chosen household, those who left included. */
  members: readonly Member[]
  /** People already in the saved split: someone who left may stay, but nobody can be added. */
  existingMemberIds: ReadonlySet<string>
  /** The transaction's amount, or `null` while it is empty or invalid. */
  amountMinor: number | null
  currency: string
  categoryName: string
  /** The household the split is for, once it is known. */
  householdId: string | null
}

export interface ResolvedSplit {
  description: string
  /** People who can be picked, in the order they are shown. */
  candidates: readonly Member[]
  selectedIds: readonly string[]
  /** Equal mode: each selected person's share. Empty until there is an amount. */
  equalShares: readonly Share[]
  /** Exact mode: what was typed for each person, as minor units, or `null` when invalid. */
  exactAmounts: ReadonlyMap<string, number | null>
  /** Exact mode: what is still to share, or `null` without an amount. */
  leftToShare: number | null
  problems: readonly SplitProblem[]
  /** What to send, or `null` while anything is wrong. */
  body: SplitWrite | null
}

function truncate(text: string): string {
  return text.slice(0, DESCRIPTION_MAX_LENGTH)
}

export function pickCandidates(members: readonly Member[], existing: ReadonlySet<string>) {
  return members.filter((member) => member.is_active || existing.has(member.id))
}

function exactAmountsFor(
  draft: SplitDraft,
  selectedIds: readonly string[],
  currency: string,
): Map<string, number | null> {
  const amounts = new Map<string, number | null>()
  for (const memberId of selectedIds) {
    const typed = draft.amountInputs[memberId]?.trim() ?? ''
    // A blank box counts as nothing, so people only type the shares that are not zero.
    const amount = typed === '' ? 0 : parseAmountInput(typed, currency)
    amounts.set(memberId, amount !== null && amount >= 0 ? amount : null)
  }
  return amounts
}

function findProblems(
  draft: SplitDraft,
  context: SplitContext,
  parts: Pick<ResolvedSplit, 'description' | 'selectedIds' | 'exactAmounts' | 'leftToShare'>,
): SplitProblem[] {
  const problems: SplitProblem[] = []
  if (context.householdId === null) problems.push('no_household')
  if (parts.description.trim() === '') problems.push('no_description')
  if (parts.selectedIds.length === 0) problems.push('no_people')
  if (context.amountMinor === null) problems.push('no_amount')
  if (draft.mode === 'exact') {
    if ([...parts.exactAmounts.values()].includes(null)) problems.push('bad_share')
    else if (parts.leftToShare !== null && parts.leftToShare !== 0) {
      problems.push('shares_do_not_add_up')
    }
  }
  return problems
}

function buildBody(
  draft: SplitDraft,
  context: SplitContext,
  parts: Pick<ResolvedSplit, 'description' | 'selectedIds' | 'exactAmounts'>,
): SplitWrite | null {
  if (context.householdId === null) return null
  const base = {
    household_id: context.householdId,
    description: parts.description.trim(),
    split_mode: draft.mode,
  }
  if (draft.mode === 'equal') return { ...base, member_ids: [...parts.selectedIds] }
  return {
    ...base,
    shares: parts.selectedIds.map((memberId) => ({
      member_id: memberId,
      amount_minor: parts.exactAmounts.get(memberId) ?? 0,
    })),
  }
}

/** Everything the form shows and saves, worked out from the draft and its surroundings. */
export function resolveSplit(draft: SplitDraft, context: SplitContext): ResolvedSplit {
  const candidates = pickCandidates(context.members, context.existingMemberIds)
  const selectedIds = candidates
    .filter((member) =>
      draft.includedIds === null ? member.is_active : draft.includedIds.includes(member.id),
    )
    .map((member) => member.id)
  const description = truncate(draft.description ?? context.categoryName)
  const equalShares =
    draft.mode === 'equal' && context.amountMinor !== null
      ? splitEqually(context.amountMinor, selectedIds)
      : []
  const exactAmounts = exactAmountsFor(draft, selectedIds, context.currency)
  const typed = [...exactAmounts.values()].map((amount) => amount ?? 0)
  const leftToShare =
    draft.mode === 'exact' && context.amountMinor !== null
      ? amountLeftToShare(context.amountMinor, typed)
      : null
  const parts = { description, selectedIds, exactAmounts, leftToShare }
  const problems = findProblems(draft, context, parts)
  return {
    description,
    candidates,
    selectedIds,
    equalShares,
    exactAmounts,
    leftToShare,
    problems,
    body: problems.length === 0 ? buildBody(draft, context, parts) : null,
  }
}

/** The household a draft is for: its choice, else the only one, else the first. */
export function chosenHouseholdId(
  draft: SplitDraft,
  householdIds: readonly string[],
): string | null {
  if (draft.householdId !== null && householdIds.includes(draft.householdId)) {
    return draft.householdId
  }
  return householdIds[0] ?? null
}
