import { useId } from 'react'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import { type ChartConfig, ChartContainer, ChartTooltip } from '@/components/ui/chart'
import { formatMoney } from '@/lib/money'

import { ChartFigure, type ChartTableColumn } from './chart-figure'
import { type BalancePoint, formatAxisMoney, toSvgId } from './chart-format'
import { MoneyTooltip } from './money-tooltip'

interface BalanceTrendChartProps {
  data: readonly BalancePoint[]
  currency: string
  title?: string
  className?: string
}

const SERIES_LABELS = { balanceMinor: 'Balance' } as const

const CHART_CONFIG = {
  balanceMinor: { label: SERIES_LABELS.balanceMinor, color: 'var(--chart-balance)' },
} satisfies ChartConfig

/** Area chart of the balance over time, with a soft gradient under the line. */
export function BalanceTrendChart({
  data,
  currency,
  title = 'Balance trend',
  className,
}: BalanceTrendChartProps) {
  const gradientId = `balance-fill-${toSvgId(useId())}`
  const columns: ChartTableColumn<BalancePoint>[] = [
    { header: 'Date', cell: (point) => point.label },
    { header: 'Balance', cell: (point) => formatMoney(point.balanceMinor, currency) },
  ]

  return (
    <ChartFigure
      title={title}
      isEmpty={data.length === 0}
      emptyMessage="Your balance over time appears here once you have accounts and transactions."
      rows={data}
      columns={columns}
      rowKey={(point) => point.date}
      className={className}
    >
      <ChartContainer config={CHART_CONFIG} className="aspect-auto h-64 w-full">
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
            content={<MoneyTooltip currency={currency} seriesLabels={SERIES_LABELS} />}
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
