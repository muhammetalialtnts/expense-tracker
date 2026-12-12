import { CategorySpendingChart } from '@/components/charts/category-spending-chart'
import { formatShare } from '@/components/charts/chart-format'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DashboardCard, QueryContent } from '@/features/dashboard/components/dashboard-card'
import { toCategorySpending } from '@/features/dashboard/chart-data'
import type { components } from '@/lib/api-types'
import { MoneyAmount } from '@/components/money/money-amount'

import { useCategoryBreakdown } from '../api'
import type { ReportFilters } from '../report-filters'
import { useMessages } from '@/i18n/language-context'

type Breakdown = components['schemas']['ByCategoryRead']

const CHART_LOADING_CLASS = 'h-64'

function BreakdownTable({
  breakdown,
  isApproximate,
}: {
  breakdown: Breakdown
  isApproximate: boolean
}) {
  const { currency, total_minor: total } = breakdown
  const { common, charts, reports } = useMessages()
  return (
    <Table aria-label={reports.tableLabel}>
      <TableHeader>
        <TableRow>
          <TableHead>{charts.category}</TableHead>
          <TableHead className="text-right">{charts.amount}</TableHead>
          <TableHead className="text-right">{charts.share}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {breakdown.categories.map((category) => (
          <TableRow key={category.category_id}>
            <TableCell>
              <span className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: category.color }}
                />
                {category.name}
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              <MoneyAmount
                amountMinor={category.total_minor}
                currency={currency}
                isApproximate={isApproximate}
              />
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatShare(category.total_minor, total)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>{common.total}</TableCell>
          <TableCell className="text-right tabular-nums">
            <MoneyAmount amountMinor={total} currency={currency} isApproximate={isApproximate} />
          </TableCell>
          <TableCell className="text-right tabular-nums">{formatShare(total, total)}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  )
}

/** Totals per top-level category (subcategories included) for the report's filters. */
export function CategoryBreakdown({
  filters,
  convert,
}: {
  filters: ReportFilters
  /** `filters.currency` is then the default currency and every other currency is converted. */
  convert: boolean
}) {
  const breakdown = useCategoryBreakdown(filters, convert)
  const { reports } = useMessages()
  const title = reports.breakdownTitle[filters.kind]
  return (
    <DashboardCard title={title}>
      <QueryContent
        query={breakdown}
        loadingLabel={reports.breakdownLoading[filters.kind]}
        errorMessage={reports.loadFailed}
        loadingRows={1}
        loadingClassName={CHART_LOADING_CLASS}
      >
        {(data) => (
          <div className="grid gap-6 lg:grid-cols-2">
            <CategorySpendingChart
              title={title}
              data={toCategorySpending(data.categories)}
              currency={data.currency}
              isApproximate={convert}
              emptyMessage={reports.emptyPeriod[filters.kind]}
            />
            {data.categories.length > 0 ? (
              <BreakdownTable breakdown={data} isApproximate={convert} />
            ) : null}
          </div>
        )}
      </QueryContent>
    </DashboardCard>
  )
}
