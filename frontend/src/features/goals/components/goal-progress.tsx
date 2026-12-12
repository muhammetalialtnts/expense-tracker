import { Progress } from '@/components/ui/progress'

interface GoalProgressProps {
  /** Names the bar for screen readers, e.g. "Holiday saved". */
  label: string
  /** Whole percent, rounded down by the API, so 100 means the goal is reached. */
  percent: number
  /** Read out instead of a bare percentage, e.g. "40% saved, €400.00 of €1,000.00". */
  valueText: string
}

export function GoalProgress({ label, percent, valueText }: GoalProgressProps) {
  // shadcn's Progress uses `value` only to draw the fill and doesn't pass it to Radix, so the
  // ARIA value attributes are set here.
  return (
    <Progress
      value={percent}
      aria-label={label}
      aria-valuenow={percent}
      aria-valuetext={valueText}
      className="h-2"
    />
  )
}
