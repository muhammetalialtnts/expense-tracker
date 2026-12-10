import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
} from '@/components/ui/chart'
import { formatMoney } from '@/lib/money'

import { ChartFigure, type ChartTableColumn } from './chart-figure'
import { formatAxisMoney, hasIncomeOrExpense, type IncomeExpensePeriod } from './chart-format'
import { MoneyTooltip } from './money-tooltip'

interface IncomeExpenseChartProps {
  data: readonly IncomeExpensePeriod[]
  currency: string
  title?: string
  className?: string
}

const SERIES_LABELS = { incomeMinor: 'Income', expenseMinor: 'Expense' } as const

const CHART_CONFIG = {
  incomeMinor: { label: SERIES_LABELS.incomeMinor, color: 'var(--chart-income)' },
  expenseMinor: { label: SERIES_LABELS.expenseMinor, color: 'var(--chart-expense)' },
} satisfies ChartConfig

/** Grouped bars of income and expense per period (month, week…), coloured by theme variables. */
export function IncomeExpenseChart({
  data,
  currency,
  title = 'Income vs expense',
  className,
}: IncomeExpenseChartProps) {
  const columns: ChartTableColumn<IncomeExpensePeriod>[] = [
    { header: 'Period', cell: (period) => period.label },
    { header: 'Income', cell: (period) => formatMoney(period.incomeMinor, currency) },
    { header: 'Expense', cell: (period) => formatMoney(period.expenseMinor, currency) },
  ]

  return (
    <ChartFigure
      title={title}
      isEmpty={!hasIncomeOrExpense(data)}
      emptyMessage="Income and expenses per period appear here once you record transactions."
      rows={data}
      columns={columns}
      rowKey={(period) => period.period}
      className={className}
    >
      <ChartContainer config={CHART_CONFIG} className="aspect-auto h-64 w-full">
        <BarChart data={[...data]} accessibilityLayer={false}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={64}
            allowDecimals={false}
            tickFormatter={(value: unknown) => formatAxisMoney(value, currency)}
          />
          <ChartTooltip
            cursor={false}
            content={<MoneyTooltip currency={currency} seriesLabels={SERIES_LABELS} />}
          />
          {/* Keep the legend in series order (income first), not alphabetical. */}
          <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
          <Bar dataKey="incomeMinor" fill="var(--color-incomeMinor)" radius={4} />
          <Bar dataKey="expenseMinor" fill="var(--color-expenseMinor)" radius={4} />
        </BarChart>
      </ChartContainer>
    </ChartFigure>
  )
}
