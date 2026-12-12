import { useId } from 'react'

import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useMessages } from '@/i18n/language-context'
import { formatMoney } from '@/lib/money'

import type { Member } from '../api'
import type { SplitDraft } from './split-draft'
import type { ResolvedSplit } from './split-draft'

interface SplitPeopleProps {
  draft: SplitDraft
  resolved: ResolvedSplit
  currency: string
  onChange: (changes: Partial<SplitDraft>) => void
}

/** The people who can share the expense, with each one's share (or box for it). */
export function SplitPeople({ draft, resolved, currency, onChange }: SplitPeopleProps) {
  const { split } = useMessages().households
  const legendId = useId()

  const toggle = (memberId: string, isChecked: boolean) => {
    const rest = resolved.selectedIds.filter((id) => id !== memberId)
    // Keep the order the people are shown in.
    const next = isChecked ? [...rest, memberId] : rest
    onChange({
      includedIds: resolved.candidates.map((m) => m.id).filter((id) => next.includes(id)),
    })
  }

  return (
    <div role="group" aria-labelledby={legendId} className="flex flex-col gap-2">
      <p id={legendId} className="text-sm font-medium">
        {split.people}
      </p>
      <ul className="flex flex-col gap-2">
        {resolved.candidates.map((member) => (
          <PersonRow
            key={member.id}
            member={member}
            isSelected={resolved.selectedIds.includes(member.id)}
            draft={draft}
            resolved={resolved}
            currency={currency}
            onToggle={toggle}
            onChange={onChange}
          />
        ))}
      </ul>
    </div>
  )
}

interface PersonRowProps {
  member: Member
  isSelected: boolean
  draft: SplitDraft
  resolved: ResolvedSplit
  currency: string
  onToggle: (memberId: string, isChecked: boolean) => void
  onChange: (changes: Partial<SplitDraft>) => void
}

function PersonRow({
  member,
  isSelected,
  draft,
  resolved,
  currency,
  onToggle,
  onChange,
}: PersonRowProps) {
  const { split } = useMessages().households
  const id = useId()
  const name = member.is_me ? split.you : member.display_name
  const share = resolved.equalShares.find((candidate) => candidate.memberId === member.id)

  return (
    <li className="flex items-center gap-3">
      <Checkbox
        id={id}
        checked={isSelected}
        onCheckedChange={(checked) => {
          onToggle(member.id, checked === true)
        }}
      />
      <label htmlFor={id} className="min-w-0 flex-1 truncate text-sm">
        {name}
        {member.is_active ? null : (
          <span className="text-muted-foreground"> ({split.hasLeft})</span>
        )}
      </label>
      {isSelected && draft.mode === 'equal' && share ? (
        <span className="text-sm tabular-nums" aria-label={split.share(name)}>
          {formatMoney(share.amountMinor, currency)}
        </span>
      ) : null}
      {isSelected && draft.mode === 'exact' ? (
        <Input
          className="w-32 text-right tabular-nums"
          inputMode="decimal"
          autoComplete="off"
          aria-label={split.amountFor(name, currency)}
          aria-invalid={resolved.exactAmounts.get(member.id) === null}
          value={draft.amountInputs[member.id] ?? ''}
          onChange={(event) => {
            onChange({ amountInputs: { ...draft.amountInputs, [member.id]: event.target.value } })
          }}
        />
      ) : null}
    </li>
  )
}
