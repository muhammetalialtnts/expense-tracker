import { CircleAlert, EllipsisVertical, Pencil, Repeat, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Category } from '@/features/categories/api'
import { CategoryIcon } from '@/features/categories/components/category-icon'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

import type { Budget } from '../api'
import { getBudgetStatus, getBudgetTotal } from '../budget-status'
import { BudgetProgress } from './budget-progress'
import { useMessages } from '@/i18n/language-context'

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
  onRepeatsChange: (budget: Budget, repeats: boolean) => void
}

/** One budget: its category, a coloured progress bar, and spent / budget / remaining. */
export function BudgetCard({
  budget,
  category,
  label,
  onEdit,
  onDelete,
  onRepeatsChange,
}: BudgetCardProps) {
  const { currency, spent_minor: spent, remaining_minor: remaining, percent_used } = budget
  const status = getBudgetStatus(budget)
  const total = getBudgetTotal(budget)
  const money = (amountMinor: number) => formatMoney(amountMinor, currency)
  const { common, budgets } = useMessages()
  const text = budgets.card
  const isOverspent = remaining < 0
  const remainingText = isOverspent
    ? text.overBudget(money(-remaining))
    : text.left(money(remaining))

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
          {budget.repeats ? (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Repeat className="size-3" aria-hidden />
              {text.repeats}
            </p>
          ) : null}
          {budget.rollover ? (
            <p className="text-xs text-muted-foreground">
              {budget.carried_over_minor > 0
                ? text.carriedOver(money(budget.carried_over_minor))
                : text.rollsOver}
            </p>
          ) : null}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={text.actions(label)}>
              <EllipsisVertical aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto whitespace-nowrap">
            <DropdownMenuItem
              onSelect={() => {
                onEdit(budget)
              }}
            >
              <Pencil aria-hidden />
              {common.edit}
            </DropdownMenuItem>
            <DropdownMenuCheckboxItem
              checked={budget.repeats}
              onCheckedChange={(checked) => {
                onRepeatsChange(budget, checked)
              }}
            >
              {text.repeatMonthly}
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                onDelete(budget)
              }}
            >
              <Trash2 aria-hidden />
              {common.delete}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <BudgetProgress
        label={text.used(label)}
        percentUsed={percent_used}
        status={status}
        valueText={text.usedValue(percent_used, remainingText)}
      />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <p>
          <span className="font-medium tabular-nums">{money(spent)}</span>
          <span className="text-muted-foreground">{text.spentOf(money(total))}</span>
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
          <span className="text-muted-foreground tabular-nums">{text.percent(percent_used)}</span>
        </p>
      </div>
    </li>
  )
}
