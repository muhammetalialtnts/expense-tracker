import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { toServerFormErrors } from '@/features/auth/form-errors'
import { useMessages } from '@/i18n/language-context'
import { ApiError } from '@/lib/api-client'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import { type Goal, type GoalEntry, useDeleteGoalEntry, useGoalEntries } from '../api'

const BALANCE_TOO_LOW = 'GOAL_BALANCE_TOO_LOW'
const LOADING_ROW_COUNT = 3

interface GoalEntriesDialogProps {
  goal: Goal
  onOpenChange: (open: boolean) => void
}

/** The money added to and taken out of a goal, with a way to delete a mistaken entry. */
export function GoalEntriesDialog({ goal, onOpenChange }: GoalEntriesDialogProps) {
  const { common, goals } = useMessages()
  const text = goals.history
  const entries = useGoalEntries(goal.id)

  const renderBody = () => {
    if (entries.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button
            variant="outline"
            onClick={() => {
              void entries.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (entries.isPending) {
      return (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label={text.loading}>
          {Array.from({ length: LOADING_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-10" />
          ))}
        </div>
      )
    }
    if (entries.data.length === 0) {
      return <p className="text-sm text-muted-foreground">{text.empty}</p>
    }
    return (
      <ul aria-label={text.listLabel} className="flex max-h-80 flex-col divide-y overflow-y-auto">
        {entries.data.map((entry) => (
          <EntryRow key={entry.id} goal={goal} entry={entry} />
        ))}
      </ul>
    )
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{text.title(goal.name)}</DialogTitle>
          <DialogDescription>{text.description}</DialogDescription>
        </DialogHeader>
        {renderBody()}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false)
            }}
          >
            {text.done}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface EntryRowProps {
  goal: Goal
  entry: GoalEntry
}

function EntryRow({ goal, entry }: EntryRowProps) {
  const { goals } = useMessages()
  const text = goals.history
  const deleteEntry = useDeleteGoalEntry()
  const isAdded = entry.amount_minor > 0
  const amount = formatMoney(entry.amount_minor, goal.currency, { signDisplay: 'always' })
  const summary = `${formatIsoDate(entry.entry_date)}, ${amount}`

  const onDelete = async () => {
    try {
      await deleteEntry.mutateAsync({ goalId: goal.id, entryId: entry.id })
    } catch (error) {
      toast.error(
        error instanceof ApiError && error.code === BALANCE_TOO_LOW
          ? text.tooLow
          : toServerFormErrors(error, []).form,
      )
      return
    }
    toast.success(text.removedToast)
  }

  return (
    <li className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className="font-medium tabular-nums">{amount}</span>{' '}
          <span className="text-muted-foreground">{isAdded ? text.added : text.takenOut}</span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {formatIsoDate(entry.entry_date)}
          {entry.note ? ` · ${entry.note}` : null}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        disabled={deleteEntry.isPending}
        aria-label={text.remove(summary)}
        onClick={() => void onDelete()}
      >
        <Trash2 aria-hidden />
      </Button>
    </li>
  )
}
