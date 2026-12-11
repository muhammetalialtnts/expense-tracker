import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import {
  DASHBOARD_PERIODS,
  type DashboardPeriod,
  parsePeriod,
  PERIOD_LABELS,
} from '../dashboard-period'

interface PeriodSelectProps {
  value: DashboardPeriod
  onChange: (period: DashboardPeriod) => void
}

export function PeriodSelect({ value, onChange }: PeriodSelectProps) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        onChange(parsePeriod(next))
      }}
    >
      <SelectTrigger aria-label="Period" className="w-full sm:w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {DASHBOARD_PERIODS.map((period) => (
          <SelectItem key={period} value={period}>
            {PERIOD_LABELS[period]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
