import { formatChartMoney, type MoneyTooltipItem, tooltipItemColor } from './chart-format'

interface MoneyTooltipProps {
  currency: string
  /** Converted amounts are shown with a leading "≈". */
  isApproximate?: boolean
  /** Display names per series `dataKey` (e.g. `{ incomeMinor: 'Income' }`); else the item name. */
  seriesLabels?: Readonly<Record<string, string>>
  /** Hide the heading, e.g. for the donut where each item already names its category. */
  hideLabel?: boolean
  // Injected by Recharts when it clones the tooltip element.
  active?: boolean
  payload?: readonly MoneyTooltipItem[]
  label?: string | number
}

function itemName(item: MoneyTooltipItem, seriesLabels: MoneyTooltipProps['seriesLabels']): string {
  if (typeof item.dataKey === 'string' && seriesLabels?.[item.dataKey]) {
    return seriesLabels[item.dataKey] ?? item.dataKey
  }
  return typeof item.name === 'string' || typeof item.name === 'number' ? String(item.name) : ''
}

/**
 * Tooltip content for every money chart: amounts formatted with `formatMoney`, matching the shadcn
 * chart tooltip's look. Pass it as `<ChartTooltip content={<MoneyTooltip currency="USD" />} />`.
 */
export function MoneyTooltip({
  currency,
  isApproximate = false,
  seriesLabels,
  hideLabel = false,
  active,
  payload,
  label,
}: MoneyTooltipProps) {
  if (!active || !payload?.length) return null

  return (
    <div className="grid min-w-32 items-start gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      {!hideLabel && label !== undefined && <div className="font-medium">{label}</div>}
      <div className="grid gap-1.5">
        {payload.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-[2px]"
              style={{ backgroundColor: tooltipItemColor(item) }}
              aria-hidden
            />
            <span className="flex-1 text-muted-foreground">{itemName(item, seriesLabels)}</span>
            <span className="font-mono font-medium text-foreground tabular-nums">
              {formatChartMoney(item.value, currency, undefined, isApproximate)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
