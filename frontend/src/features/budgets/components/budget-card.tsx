import { CircleAlert, EllipsisVertical, Pencil, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Category } from '@/features/categories/api'
import { CategoryIcon } from '@/features/categories/components/category-icon'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

import type { Budget } from '../api'
import { getBudgetStatus, getBudgetTotal } from '../budget-status'
import { BudgetProgress } from './budget-progress'

/** Shown if the category is missing from the list (it was just deleted in another tab). */
const FALLBACK_ICON = 'circle-ellipsis'
const FALLBACK_COLOR = '#737373'

interface BudgetCardProps {
  budget: Budget
  category: Category | undefined
  /** "Food" or "Food › Groceries". */
  label: string
  onEdit: (budget: Budget) => void
  onDelete: (budget: Budget) => void
}

/** One budget: its category, a coloured progress bar, and spent / budget / remaining. */
export function BudgetCard({ budget, category, label, onEdit, onDelete }: BudgetCardProps) {
  const { currency, spent_minor: spent, remaining_minor: remaining, percent_used } = budget
  const status = getBudgetStatus(budget)
  const total = getBudgetTotal(budget)
  const money = (amountMinor: number) => formatMoney(amountMinor, currency)
  const isOverspent = remaining < 0
  const remainingText = isOverspent
    ? `${money(-remaining)} over budget`
    : `${money(remaining)} left`

  return (
    <li
      aria-label={label}
      data-status={status}
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground"
    >
      <div className="flex items-center gap-3">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: category?.color ?? FALLBACK_COLOR }}
          aria-hidden
        >
          <CategoryIcon name={category?.icon ?? FALLBACK_ICON} className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium">{label}</h3>
          {budget.rollover ? (
            <p className="text-xs text-muted-foreground">
              {budget.carried_over_minor > 0
                ? `Includes ${money(budget.carried_over_minor)} carried over`
                : 'Rolls unspent money over'}
            </p>
          ) : null}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Actions for ${label} budget`}>
              <EllipsisVertical aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={() => {
                onEdit(budget)
              }}
            >
              <Pencil aria-hidden />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                onDelete(budget)
              }}
            >
              <Trash2 aria-hidden />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <BudgetProgress
        label={`${label} budget used`}
        percentUsed={percent_used}
        status={status}
        valueText={`${String(percent_used)}% used, ${remainingText}`}
      />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <p>
          <span className="font-medium tabular-nums">{money(spent)}</span>
          <span className="text-muted-foreground"> of {money(total)} spent</span>
        </p>
        <p className="flex items-center gap-1.5">
          {isOverspent ? <CircleAlert className="size-4 text-destructive" aria-hidden /> : null}
          <span
            className={cn(
              'tabular-nums',
              isOverspent ? 'font-medium text-destructive' : 'text-muted-foreground',
            )}
          >
            {remainingText}
          </span>
          <span className="text-muted-foreground tabular-nums">({String(percent_used)}%)</span>
        </p>
      </div>
    </li>
  )
}
