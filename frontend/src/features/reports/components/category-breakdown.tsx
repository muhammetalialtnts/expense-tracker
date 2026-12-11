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
import { formatMoney } from '@/lib/money'

import { useCategoryBreakdown } from '../api'
import { KIND_LABELS, type ReportFilters } from '../report-filters'

type Breakdown = components['schemas']['ByCategoryRead']

const CHART_LOADING_CLASS = 'h-64'

export const TABLE_LABEL = 'Category totals'

function BreakdownTable({ breakdown }: { breakdown: Breakdown }) {
  const { currency, total_minor: total } = breakdown
  return (
    <Table aria-label={TABLE_LABEL}>
      <TableHeader>
        <TableRow>
          <TableHead>Category</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">Share</TableHead>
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
              {formatMoney(category.total_minor, currency)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatShare(category.total_minor, total)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Total</TableCell>
          <TableCell className="text-right tabular-nums">{formatMoney(total, currency)}</TableCell>
          <TableCell className="text-right tabular-nums">{formatShare(total, total)}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  )
}

/** Totals per top-level category (subcategories included) for the report's filters. */
export function CategoryBreakdown({ filters }: { filters: ReportFilters }) {
  const breakdown = useCategoryBreakdown(filters)
  const title = `${KIND_LABELS[filters.kind]} by category`
  return (
    <DashboardCard title={title}>
      <QueryContent
        query={breakdown}
        loadingLabel={`Loading ${title.toLowerCase()}`}
        errorMessage="Could not load the report."
        loadingRows={1}
        loadingClassName={CHART_LOADING_CLASS}
      >
        {(data) => (
          <div className="grid gap-6 lg:grid-cols-2">
            <CategorySpendingChart
              title={title}
              data={toCategorySpending(data.categories)}
              currency={data.currency}
              emptyMessage={`No ${KIND_LABELS[filters.kind].toLowerCase()} in this period.`}
            />
            {data.categories.length > 0 ? <BreakdownTable breakdown={data} /> : null}
          </div>
        )}
      </QueryContent>
    </DashboardCard>
  )
}
