import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

import { type BudgetStatus, getProgressValue } from '../budget-status'

/** Theme colours (index.css `--budget-*`, with dark-mode values) for the bar's fill. */
const INDICATOR_CLASSES: Record<BudgetStatus, string> = {
  normal: '*:data-[slot=progress-indicator]:bg-budget-normal',
  warning: '*:data-[slot=progress-indicator]:bg-budget-warning',
  danger: '*:data-[slot=progress-indicator]:bg-budget-danger',
}

interface BudgetProgressProps {
  /** Names the bar for screen readers, e.g. "Food budget used". */
  label: string
  percentUsed: number
  status: BudgetStatus
  /** Read out instead of a bare percentage, e.g. "112% used, €12.00 over budget". */
  valueText: string
}

export function BudgetProgress({ label, percentUsed, status, valueText }: BudgetProgressProps) {
  const value = getProgressValue(percentUsed)
  return (
    // shadcn's Progress uses `value` only to draw the fill and doesn't pass it to Radix, so the
    // ARIA value attributes are set here.
    <Progress
      value={value}
      aria-label={label}
      aria-valuenow={value}
      aria-valuetext={valueText}
      data-status={status}
      className={cn('h-2', INDICATOR_CLASSES[status])}
    />
  )
}
