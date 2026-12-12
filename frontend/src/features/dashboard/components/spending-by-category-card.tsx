import { CategorySpendingChart } from '@/components/charts/category-spending-chart'

import { useSpendingByCategory } from '../api'
import { toCategorySpending } from '../chart-data'
import type { DateRange } from '../dashboard-period'
import { DashboardCard, QueryContent } from './dashboard-card'
import { useMessages } from '@/i18n/language-context'

interface SpendingByCategoryCardProps {
  range: DateRange
  currency: string
  className?: string
}

const CHART_LOADING_CLASS = 'h-64'

export function SpendingByCategoryCard({
  range,
  currency,
  className,
}: SpendingByCategoryCardProps) {
  const text = useMessages().dashboard.charts
  const spending = useSpendingByCategory({ ...range, currency })
  return (
    <DashboardCard title={text.spending} className={className}>
      <QueryContent
        query={spending}
        loadingLabel={text.spendingLoading}
        errorMessage={text.spendingFailed}
        loadingRows={1}
        loadingClassName={CHART_LOADING_CLASS}
      >
        {(data) => (
          <CategorySpendingChart
            data={toCategorySpending(data.categories)}
            currency={data.currency}
          />
        )}
      </QueryContent>
    </DashboardCard>
  )
}
