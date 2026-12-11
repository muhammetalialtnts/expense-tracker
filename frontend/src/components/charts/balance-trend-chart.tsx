import { useId } from 'react'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import { type ChartConfig, ChartContainer, ChartTooltip } from '@/components/ui/chart'
import { formatMoney } from '@/lib/money'

import { ChartFigure, type ChartTableColumn } from './chart-figure'
import { type BalancePoint, formatAxisMoney, toSvgId } from './chart-format'
import { MoneyTooltip } from './money-tooltip'
import { useMessages } from '@/i18n/language-context'

interface BalanceTrendChartProps {
  data: readonly BalancePoint[]
  currency: string
  title?: string
  className?: string
}

/** Area chart of the balance over time, with a soft gradient under the line. */
export function BalanceTrendChart({ data, currency, title, className }: BalanceTrendChartProps) {
  const { charts } = useMessages()
  const seriesLabels = { balanceMinor: charts.balance }
  const chartConfig = {
    balanceMinor: { label: seriesLabels.balanceMinor, color: 'var(--chart-balance)' },
  } satisfies ChartConfig
  const gradientId = `balance-fill-${toSvgId(useId())}`
  const columns: ChartTableColumn<BalancePoint>[] = [
    { header: charts.date, cell: (point) => point.label },
    { header: charts.balance, cell: (point) => formatMoney(point.balanceMinor, currency) },
  ]

  return (
    <ChartFigure
      title={title ?? charts.balanceTrend}
      isEmpty={data.length === 0}
      emptyMessage={charts.balanceEmpty}
      rows={data}
      columns={columns}
      rowKey={(point) => point.date}
      className={className}
    >
      <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
        <AreaChart data={[...data]} accessibilityLayer={false}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-balanceMinor)" stopOpacity={0.4} />
              <stop offset="95%" stopColor="var(--color-balanceMinor)" stopOpacity={0.05} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={64}
            allowDecimals={false}
            tickFormatter={(value: unknown) => formatAxisMoney(value, currency)}
          />
          <ChartTooltip
            content={<MoneyTooltip currency={currency} seriesLabels={seriesLabels} />}
          />
          <Area
            dataKey="balanceMinor"
            type="monotone"
            stroke="var(--color-balanceMinor)"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
          />
        </AreaChart>
      </ChartContainer>
    </ChartFigure>
  )
}
