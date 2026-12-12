import { useId } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useMessages } from '@/i18n/language-context'
import { formatMoney } from '@/lib/money'

import { DESCRIPTION_MAX_LENGTH, type SplitDraft, type SplitMode } from './split-draft'
import { SplitPeople } from './split-people'
import type { SplitEditor } from './use-split-editor'

interface SplitSectionProps {
  editor: SplitEditor
  currency: string
}

const MODES: readonly SplitMode[] = ['equal', 'exact']

/**
 * "Split with a household" in the transaction form. Off until the person turns it on. It only
 * draws what `useSplitEditor` works out.
 */
export function SplitSection({ editor, currency }: SplitSectionProps) {
  const { split } = useMessages().households
  const switchId = useId()
  if (!editor.isVisible) return null

  if (editor.splitLoad === 'failed') {
    return (
      <section className="flex flex-col items-start gap-2" aria-label={split.title}>
        <FormError message={split.loadSplitFailed} />
        <Button type="button" variant="outline" size="sm" onClick={editor.retry}>
          {split.retry}
        </Button>
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border p-3" aria-label={split.title}>
      <Field orientation="horizontal">
        <Switch
          id={switchId}
          checked={editor.draft.isOn}
          disabled={editor.splitLoad === 'loading'}
          onCheckedChange={(isOn) => {
            editor.change({ isOn })
          }}
        />
        <div className="flex flex-col gap-0.5">
          <FieldLabel htmlFor={switchId}>{split.switchLabel}</FieldLabel>
          <FieldDescription>{split.switchHint}</FieldDescription>
        </div>
      </Field>
      {editor.draft.isOn ? <SplitDetails editor={editor} currency={currency} /> : null}
    </section>
  )
}

function SplitDetails({ editor, currency }: SplitSectionProps) {
  const { split } = useMessages().households

  if (editor.householdsLoad === 'failed' || editor.membersLoad === 'failed') {
    return (
      <div className="flex flex-col items-start gap-2">
        <FormError message={split.loadHouseholdsFailed} />
        <Button type="button" variant="outline" size="sm" onClick={editor.retry}>
          {split.retry}
        </Button>
      </div>
    )
  }
  if (editor.membersLoad === 'loading') {
    return <Skeleton className="h-24" aria-busy="true" aria-label={split.loadingSplit} />
  }

  const { draft, resolved } = editor
  return (
    <div className="flex flex-col gap-4">
      <HouseholdChoice editor={editor} />
      <DescriptionField editor={editor} />
      <ModeChoice mode={draft.mode} onChange={editor.change} />
      <SplitPeople draft={draft} resolved={resolved} currency={currency} onChange={editor.change} />
      <SplitSummary editor={editor} currency={currency} />
      {editor.hasTriedToSave && resolved.problems.length > 0 ? (
        <ul className="flex flex-col gap-1" aria-label={split.title}>
          {resolved.problems.map((problem) => (
            <li key={problem}>
              <FormError message={split.problems[problem]} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function HouseholdChoice({ editor }: { editor: SplitEditor }) {
  const { split } = useMessages().households
  const id = useId()
  if (editor.householdIds.length <= 1) return null
  return (
    <Field>
      <FieldLabel htmlFor={id}>{split.household}</FieldLabel>
      <Select
        value={editor.chosenHouseholdId ?? ''}
        onValueChange={(householdId) => {
          // The people and amounts belong to the household they were typed for.
          editor.change({ householdId, includedIds: null, amountInputs: {} })
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={split.chooseHousehold} />
        </SelectTrigger>
        <SelectContent>
          {editor.householdIds.map((householdId) => (
            <SelectItem key={householdId} value={householdId}>
              {editor.householdNames.get(householdId)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

function DescriptionField({ editor }: { editor: SplitEditor }) {
  const { split } = useMessages().households
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <Field>
      <FieldLabel htmlFor={id}>{split.description}</FieldLabel>
      <Input
        id={id}
        autoComplete="off"
        maxLength={DESCRIPTION_MAX_LENGTH}
        aria-describedby={hintId}
        value={editor.draft.description ?? editor.resolved.description}
        onChange={(event) => {
          editor.change({ description: event.target.value })
        }}
      />
      <FieldDescription id={hintId}>{split.descriptionHint}</FieldDescription>
    </Field>
  )
}

interface ModeChoiceProps {
  mode: SplitMode
  onChange: (changes: Partial<SplitDraft>) => void
}

function ModeChoice({ mode, onChange }: ModeChoiceProps) {
  const { split } = useMessages().households
  const prefix = useId()
  const labels: Record<SplitMode, string> = { equal: split.equal, exact: split.exact }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{split.mode}</p>
      <RadioGroup
        value={mode}
        aria-label={split.mode}
        className="flex flex-wrap gap-4"
        onValueChange={(next) => {
          const chosen = MODES.find((candidate) => candidate === next)
          if (chosen) onChange({ mode: chosen })
        }}
      >
        {MODES.map((option) => (
          <div key={option} className="flex items-center gap-2">
            <RadioGroupItem id={`${prefix}-${option}`} value={option} />
            <Label htmlFor={`${prefix}-${option}`}>{labels[option]}</Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  )
}

function SplitSummary({ editor, currency }: SplitSectionProps) {
  const { split } = useMessages().households
  const { draft, resolved } = editor
  if (draft.mode === 'equal') {
    const hasAmount = resolved.equalShares.length > 0
    return hasAmount ? null : <p className="text-sm text-muted-foreground">{split.enterAmount}</p>
  }
  const { leftToShare } = resolved
  if (leftToShare === null)
    return <p className="text-sm text-muted-foreground">{split.enterAmount}</p>
  const text =
    leftToShare === 0
      ? split.allShared
      : leftToShare > 0
        ? split.leftToShare(formatMoney(leftToShare, currency))
        : split.tooMuch(formatMoney(-leftToShare, currency))
  return (
    <p className="text-sm" role="status">
      {text}
    </p>
  )
}
