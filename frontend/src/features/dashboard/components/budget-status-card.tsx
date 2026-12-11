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
import { useMessages } from '@/i18n/language-context'

/** The most-used budgets first; the rest are on /budgets. */
const MAX_BUDGET_ROWS = 5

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
  const text = useMessages().dashboard.budgets

  const renderContent = () => {
    if (budgets.isError || categories.isError) {
      return (
        <CardError
          message={text.loadFailed}
          onRetry={() => {
            void budgets.refetch()
            void categories.refetch()
          }}
        />
      )
    }
    if (budgets.isPending || categories.isPending) {
      return <CardLoading label={text.loading} />
    }
    if (budgets.data.data.length === 0) return <NoBudgets />
    const names = new Map(categories.data.map((category) => [category.id, category.name]))
    return <BudgetList budgets={budgets.data.data} names={names} />
  }

  return (
    <DashboardCard
      title={text.title}
      link={{ to: '/budgets', label: text.all }}
      className={className}
    >
      {renderContent()}
    </DashboardCard>
  )
}

function NoBudgets() {
  const text = useMessages().dashboard.budgets
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PiggyBank aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{text.emptyTitle}</EmptyTitle>
        <EmptyDescription>{text.emptyDescription}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline" size="sm">
          <Link to="/budgets">{text.setUp}</Link>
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
  const { common, dashboard } = useMessages()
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
            name={names.get(budget.category_id) ?? dashboard.budgets.unknownCategory}
          />
        ))}
      </ul>
      {hiddenCount > 0 ? (
        <p className="text-sm text-muted-foreground">{common.andMore(hiddenCount)}</p>
      ) : null}
    </div>
  )
}

function BudgetRow({ budget, name }: { budget: Budget; name: string }) {
  const status = budgetStatus(budget.percent_used, budget.remaining_minor)
  const text = useMessages().dashboard.budgets
  const statusLabel = status === 'ok' ? null : text[status]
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
        aria-valuetext={text.used(percentText)}
        aria-label={text.budgetUsed(name)}
        className={cn('h-2', BAR_CLASSES[status])}
      />
      <p className="text-xs text-muted-foreground tabular-nums">
        {text.spentOf(
          formatMoney(budget.spent_minor, budget.currency),
          formatMoney(limitMinor, budget.currency),
        )}
      </p>
    </li>
  )
}
