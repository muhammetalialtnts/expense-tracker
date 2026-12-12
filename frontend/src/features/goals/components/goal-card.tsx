import { CircleCheck, EllipsisVertical, Pencil, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useMessages } from '@/i18n/language-context'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import type { Goal } from '../api'
import { GoalProgress } from './goal-progress'

interface GoalCardProps {
  goal: Goal
  onEdit: (goal: Goal) => void
  onDelete: (goal: Goal) => void
  onAddMoney: (goal: Goal) => void
  onTakeOut: (goal: Goal) => void
  onShowEntries: (goal: Goal) => void
}

/** One savings goal: progress, saved of target, date and the monthly amount. */
export function GoalCard({
  goal,
  onEdit,
  onDelete,
  onAddMoney,
  onTakeOut,
  onShowEntries,
}: GoalCardProps) {
  const { common, goals } = useMessages()
  const text = goals.card
  const money = (amountMinor: number) => formatMoney(amountMinor, goal.currency)

  return (
    <li
      aria-label={goal.name}
      data-reached={goal.is_reached}
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium">{goal.name}</h3>
          <p className="text-xs text-muted-foreground">
            {goal.target_date ? text.targetDate(formatIsoDate(goal.target_date)) : text.noDate}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={text.actions(goal.name)}>
              <EllipsisVertical aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto whitespace-nowrap">
            <DropdownMenuItem
              onSelect={() => {
                onEdit(goal)
              }}
            >
              <Pencil aria-hidden />
              {common.edit}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                onDelete(goal)
              }}
            >
              <Trash2 aria-hidden />
              {common.delete}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <GoalProgress
        label={text.progress(goal.name)}
        percent={goal.percent_saved}
        valueText={text.progressValue(
          goal.percent_saved,
          money(goal.saved_minor),
          money(goal.target_amount_minor),
        )}
      />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <p>
          <span className="font-medium tabular-nums">{money(goal.saved_minor)}</span>
          <span className="text-muted-foreground">
            {text.savedOf(money(goal.target_amount_minor))}
          </span>{' '}
          <span className="text-muted-foreground tabular-nums">
            {text.percent(goal.percent_saved)}
          </span>
        </p>
        <MonthlyLine goal={goal} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            onAddMoney(goal)
          }}
          aria-label={`${text.addMoney}: ${goal.name}`}
        >
          {text.addMoney}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={goal.saved_minor <= 0}
          onClick={() => {
            onTakeOut(goal)
          }}
          aria-label={`${text.takeOut}: ${goal.name}`}
        >
          {text.takeOut}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            onShowEntries(goal)
          }}
          aria-label={`${text.entries}: ${goal.name}`}
        >
          {text.entries}
        </Button>
      </div>
    </li>
  )
}

function MonthlyLine({ goal }: { goal: Goal }) {
  const text = useMessages().goals.card
  if (goal.monthly_plan === 'reached') {
    return (
      <p className="flex items-center gap-1.5 font-medium">
        <CircleCheck className="size-4" aria-hidden />
        {text.reached}
      </p>
    )
  }
  if (goal.monthly_plan === 'overdue') {
    return <p className="text-muted-foreground">{text.overdue}</p>
  }
  if (goal.monthly_plan === 'save_monthly' && goal.monthly_amount_minor != null) {
    return (
      <p className="font-medium tabular-nums">
        {text.perMonth(formatMoney(goal.monthly_amount_minor, goal.currency))}
      </p>
    )
  }
  return null
}
