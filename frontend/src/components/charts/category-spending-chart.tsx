import { Pie, PieChart } from 'recharts'

import { type ChartConfig, ChartContainer, ChartTooltip } from '@/components/ui/chart'
import { ChartFigure, type ChartTableColumn } from './chart-figure'
import { type CategorySpending, formatShare, sumMinor, visibleSlices } from './chart-format'
import { MoneyTooltip } from './money-tooltip'
import { MoneyAmount } from '@/components/money/money-amount'
import { useMessages } from '@/i18n/language-context'

interface CategorySpendingChartProps {
  data: readonly CategorySpending[]
  currency: string
  /** Converted amounts: marked "≈" everywhere they are written. */
  isApproximate?: boolean
  title?: string
  /** Shown instead of the chart when there is nothing to draw. */
  emptyMessage?: string
  className?: string
}

// Colours come from each slice's `fill` (the category colour), so the container needs no series config.
const EMPTY_CONFIG: ChartConfig = {}

/** Donut of spending per category, using the categories' own colours, with the total inside. */
export function CategorySpendingChart({
  data,
  currency,
  isApproximate = false,
  title,
  emptyMessage,
  className,
}: CategorySpendingChartProps) {
  const { charts } = useMessages()
  const slices = visibleSlices(data)
  const total = sumMinor(slices.map((slice) => slice.amountMinor))
  const columns: ChartTableColumn<CategorySpending>[] = [
    { header: charts.category, cell: (slice) => slice.name },
    {
      header: charts.amount,
      cell: (slice) => (
        <MoneyAmount
          amountMinor={slice.amountMinor}
          currency={currency}
          isApproximate={isApproximate}
        />
      ),
    },
    { header: charts.share, cell: (slice) => formatShare(slice.amountMinor, total) },
  ]

  return (
    <ChartFigure
      title={title ?? charts.spendingByCategory}
      isEmpty={slices.length === 0}
      emptyMessage={emptyMessage ?? charts.spendingEmpty}
      rows={slices}
      columns={columns}
      rowKey={(slice) => slice.categoryId}
      className={className}
    >
      <div className="@container">
        <div className="flex flex-col items-center gap-4 @lg:flex-row">
          <div className="relative w-full max-w-56 shrink-0">
            <ChartContainer config={EMPTY_CONFIG} className="aspect-square w-full">
              <PieChart accessibilityLayer={false}>
                <ChartTooltip
                  content={
                    <MoneyTooltip currency={currency} isApproximate={isApproximate} hideLabel />
                  }
                />
                <Pie
                  data={slices.map((slice) => ({ ...slice, fill: slice.color }))}
                  dataKey="amountMinor"
                  nameKey="name"
                  innerRadius="60%"
                  stroke="var(--background)"
                  strokeWidth={2}
                  // The figure is hidden from screen readers, so the keyboard must not stop in it.
                  rootTabIndex={-1}
                />
              </PieChart>
            </ChartContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-semibold tabular-nums">
                <MoneyAmount
                  amountMinor={total}
                  currency={currency}
                  isApproximate={isApproximate}
                />
              </span>
              <span className="text-xs text-muted-foreground">{charts.total}</span>
            </div>
          </div>
          <ul className="grid w-full min-w-0 gap-2 text-sm">
            {slices.map((slice) => (
              <li key={slice.categoryId} className="flex items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="flex-1 truncate">{slice.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatShare(slice.amountMinor, total)}
                </span>
                <span className="font-medium tabular-nums">
                  <MoneyAmount
                    amountMinor={slice.amountMinor}
                    currency={currency}
                    isApproximate={isApproximate}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </ChartFigure>
  )
}
