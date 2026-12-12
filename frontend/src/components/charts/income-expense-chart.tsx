import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
} from '@/components/ui/chart'
import { ChartFigure, type ChartTableColumn } from './chart-figure'
import { formatAxisMoney, hasIncomeOrExpense, type IncomeExpensePeriod } from './chart-format'
import { MoneyTooltip } from './money-tooltip'
import { MoneyAmount } from '@/components/money/money-amount'
import { useMessages } from '@/i18n/language-context'

interface IncomeExpenseChartProps {
  data: readonly IncomeExpensePeriod[]
  currency: string
  /** Converted amounts: marked "≈" everywhere they are written. */
  isApproximate?: boolean
  title?: string
  className?: string
}

/** Grouped bars of income and expense per period (month, week…), coloured by theme variables. */
export function IncomeExpenseChart({
  data,
  currency,
  isApproximate = false,
  title,
  className,
}: IncomeExpenseChartProps) {
  const { charts } = useMessages()
  const seriesLabels = { incomeMinor: charts.income, expenseMinor: charts.expense }
  const chartConfig = {
    incomeMinor: { label: seriesLabels.incomeMinor, color: 'var(--chart-income)' },
    expenseMinor: { label: seriesLabels.expenseMinor, color: 'var(--chart-expense)' },
  } satisfies ChartConfig
  const columns: ChartTableColumn<IncomeExpensePeriod>[] = [
    { header: charts.period, cell: (period) => period.label },
    {
      header: charts.income,
      cell: (period) => (
        <MoneyAmount
          amountMinor={period.incomeMinor}
          currency={currency}
          isApproximate={isApproximate}
        />
      ),
    },
    {
      header: charts.expense,
      cell: (period) => (
        <MoneyAmount
          amountMinor={period.expenseMinor}
          currency={currency}
          isApproximate={isApproximate}
        />
      ),
    },
  ]

  return (
    <ChartFigure
      title={title ?? charts.incomeVsExpense}
      isEmpty={!hasIncomeOrExpense(data)}
      emptyMessage={charts.incomeExpenseEmpty}
      rows={data}
      columns={columns}
      rowKey={(period) => period.period}
      className={className}
    >
      <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
        <BarChart data={[...data]} accessibilityLayer={false}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={64}
            allowDecimals={false}
            tickFormatter={(value: unknown) =>
              formatAxisMoney(value, currency, undefined, isApproximate)
            }
          />
          <ChartTooltip
            cursor={false}
            content={
              <MoneyTooltip
                currency={currency}
                isApproximate={isApproximate}
                seriesLabels={seriesLabels}
              />
            }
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
