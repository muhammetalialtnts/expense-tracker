import { Plus, Target } from 'lucide-react'
import { useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useMessages } from '@/i18n/language-context'
import { todayInTimeZone } from '@/lib/dates'

import { type Goal, useGoals } from '../api'
import { DeleteGoalDialog } from '../components/delete-goal-dialog'
import { GoalCard } from '../components/goal-card'
import { GoalEntriesDialog } from '../components/goal-entries-dialog'
import { GoalFormDialog } from '../components/goal-form-dialog'
import { GoalMoneyDialog } from '../components/goal-money-dialog'

const LOADING_CARD_COUNT = 4

type DialogState =
  | { mode: 'closed' }
  | { mode: 'create' }
  | { mode: 'edit'; goal: Goal }
  | { mode: 'delete'; goal: Goal }
  | { mode: 'add' | 'take_out'; goal: Goal }
  | { mode: 'entries'; goal: Goal }

const CLOSED: DialogState = { mode: 'closed' }

export function GoalsPage() {
  const { user } = useAuth()
  // The page sits behind RequireAuth, so a user is always known here.
  if (!user) return null
  return <GoalsView timeZone={user.timezone} defaultCurrency={user.default_currency} />
}

interface GoalsViewProps {
  timeZone: string
  defaultCurrency: string
}

function GoalsView({ timeZone, defaultCurrency }: GoalsViewProps) {
  const { common, goals: text } = useMessages()
  const goals = useGoals()
  const [dialog, setDialog] = useState<DialogState>(CLOSED)

  const openCreate = () => {
    setDialog({ mode: 'create' })
  }
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(CLOSED)
  }
  const openFor = (mode: 'edit' | 'delete' | 'add' | 'take_out' | 'entries') => (goal: Goal) => {
    setDialog({ mode, goal })
  }

  const renderContent = () => {
    if (goals.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button
            variant="outline"
            onClick={() => {
              void goals.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (goals.isPending) {
      return (
        <div className="grid gap-3 md:grid-cols-2" aria-busy="true" aria-label={text.loading}>
          {Array.from({ length: LOADING_CARD_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-36" />
          ))}
        </div>
      )
    }
    if (goals.data.length === 0) return <EmptyState onAdd={openCreate} />
    return (
      <ul className="grid gap-3 md:grid-cols-2" aria-label={text.listLabel}>
        {goals.data.map((goal) => (
          <GoalCard
            key={goal.id}
            goal={goal}
            onEdit={openFor('edit')}
            onDelete={openFor('delete')}
            onAddMoney={openFor('add')}
            onTakeOut={openFor('take_out')}
            onShowEntries={openFor('entries')}
          />
        ))}
      </ul>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{text.title}</h1>
          <p className="text-muted-foreground">{text.description}</p>
        </div>
        <Button disabled={goals.isPending || goals.isError} onClick={openCreate}>
          <Plus aria-hidden />
          {text.newGoal}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{text.notice}</p>

      {renderContent()}

      {dialog.mode === 'create' || dialog.mode === 'edit' ? (
        <GoalFormDialog
          key={dialog.mode === 'edit' ? dialog.goal.id : 'new'}
          goal={dialog.mode === 'edit' ? dialog.goal : null}
          defaultCurrency={defaultCurrency}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'add' || dialog.mode === 'take_out' ? (
        <GoalMoneyDialog
          key={`${dialog.mode}-${dialog.goal.id}`}
          goal={dialog.goal}
          direction={dialog.mode}
          today={todayInTimeZone(timeZone)}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'entries' ? (
        <GoalEntriesDialog key={dialog.goal.id} goal={dialog.goal} onOpenChange={closeDialog} />
      ) : null}
      {dialog.mode === 'delete' ? (
        <DeleteGoalDialog key={dialog.goal.id} goal={dialog.goal} onOpenChange={closeDialog} />
      ) : null}
    </div>
  )
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  const { empty } = useMessages().goals
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Target aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{empty.title}</EmptyTitle>
        <EmptyDescription>{empty.description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={onAdd}>
          <Plus aria-hidden />
          {empty.add}
        </Button>
      </EmptyContent>
    </Empty>
  )
}
