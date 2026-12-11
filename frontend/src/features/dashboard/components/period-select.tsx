import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import { DASHBOARD_PERIODS, type DashboardPeriod, parsePeriod } from '../dashboard-period'
import { useMessages } from '@/i18n/language-context'

interface PeriodSelectProps {
  value: DashboardPeriod
  onChange: (period: DashboardPeriod) => void
}

export function PeriodSelect({ value, onChange }: PeriodSelectProps) {
  const text = useMessages().dashboard
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        onChange(parsePeriod(next))
      }}
    >
      <SelectTrigger aria-label={text.period} className="w-full sm:w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {DASHBOARD_PERIODS.map((period) => (
          <SelectItem key={period} value={period}>
            {text.periods[period]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
