import { PiggyBank } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Progress } from '@/components/ui/progress'
import { useCategories } from '@/features/categories/api'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

import { type Budget, useMonthBudgets } from '../api'
import {
  type BudgetStatus,
  budgetBarValue,
  budgetStatus,
  formatPercent,
} from '../dashboard-display'
import { CardError, CardLoading, DashboardCard } from './dashboard-card'

/** The most-used budgets first; the rest are on /budgets. */
const MAX_BUDGET_ROWS = 5

const STATUS_LABELS: Record<BudgetStatus, string | null> = {
  ok: null,
  warning: 'Almost used',
  danger: 'Over budget',
}

// The indicator is inside shadcn's Progress; its colour is set from here, not by editing it.
const BAR_CLASSES: Record<BudgetStatus, string> = {
  ok: '',
  warning: '*:data-[slot=progress-indicator]:bg-amber-500',
  danger: '*:data-[slot=progress-indicator]:bg-destructive',
}

const STATUS_TEXT_CLASSES: Record<BudgetStatus, string> = {
  ok: 'text-muted-foreground',
  warning: 'text-amber-700 dark:text-amber-400',
  danger: 'text-destructive',
}

interface BudgetStatusCardProps {
  /** `"YYYY-MM"`: the current month in the user's time zone. */
  month: string
  className?: string
}

export function BudgetStatusCard({ month, className }: BudgetStatusCardProps) {
  const budgets = useMonthBudgets(month)
  // Budgets carry only a category id; names come from the (cached) categories list.
  const categories = useCategories()

  const renderContent = () => {
    if (budgets.isError || categories.isError) {
      return (
        <CardError
          message="Could not load your budgets."
          onRetry={() => {
            void budgets.refetch()
            void categories.refetch()
          }}
        />
      )
    }
    if (budgets.isPending || categories.isPending) {
      return <CardLoading label="Loading budgets" />
    }
    if (budgets.data.data.length === 0) return <NoBudgets />
    const names = new Map(categories.data.map((category) => [category.id, category.name]))
    return <BudgetList budgets={budgets.data.data} names={names} />
  }

  return (
    <DashboardCard
      title="Budgets this month"
      link={{ to: '/budgets', label: 'All budgets' }}
      className={className}
    >
      {renderContent()}
    </DashboardCard>
  )
}

function NoBudgets() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PiggyBank aria-hidden />
        </EmptyMedia>
        <EmptyTitle>No budgets this month</EmptyTitle>
        <EmptyDescription>
          Set monthly limits per category to see how you are doing.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline" size="sm">
          <Link to="/budgets">Set up budgets</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}

interface BudgetListProps {
  budgets: readonly Budget[]
  names: ReadonlyMap<string, string>
}

function BudgetList({ budgets, names }: BudgetListProps) {
  const sorted = [...budgets].sort((a, b) => b.percent_used - a.percent_used)
  const shown = sorted.slice(0, MAX_BUDGET_ROWS)
  const hiddenCount = sorted.length - shown.length
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-4">
        {shown.map((budget) => (
          <BudgetRow
            key={budget.id}
            budget={budget}
            name={names.get(budget.category_id) ?? 'Unknown category'}
          />
        ))}
      </ul>
      {hiddenCount > 0 ? (
        <p className="text-sm text-muted-foreground">and {hiddenCount} more</p>
      ) : null}
    </div>
  )
}

function BudgetRow({ budget, name }: { budget: Budget; name: string }) {
  const status = budgetStatus(budget.percent_used, budget.remaining_minor)
  const statusLabel = STATUS_LABELS[status]
  const limitMinor = budget.amount_minor + budget.carried_over_minor
  const barValue = budgetBarValue(budget.percent_used)
  const percentText = formatPercent(budget.percent_used)
  return (
    <li className="flex flex-col gap-1.5" data-status={status}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="truncate font-medium">{name}</span>
        <span className={cn('shrink-0 tabular-nums', STATUS_TEXT_CLASSES[status])}>
          {statusLabel ? `${statusLabel} · ` : null}
          {percentText}
        </span>
      </div>
      {/* shadcn's Progress keeps `value` for the bar only, so the ARIA values are passed here. */}
      <Progress
        value={barValue}
        aria-valuenow={barValue}
        aria-valuetext={`${percentText} used`}
        aria-label={`${name} budget used`}
        className={cn('h-2', BAR_CLASSES[status])}
      />
      <p className="text-xs text-muted-foreground tabular-nums">
        {formatMoney(budget.spent_minor, budget.currency)} of{' '}
        {formatMoney(limitMinor, budget.currency)}
      </p>
    </li>
  )
}
