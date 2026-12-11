import { BalanceTrendChart } from '@/components/charts/balance-trend-chart'
import { CategorySpendingChart } from '@/components/charts/category-spending-chart'
import { IncomeExpenseChart } from '@/components/charts/income-expense-chart'

import { useBalanceHistory, useMonthlyTimeseries, useSpendingByCategory } from '../api'
import { toBalancePoints, toCategorySpending, toIncomeExpensePeriods } from '../chart-data'
import type { DateRange } from '../dashboard-period'
import { DashboardCard, QueryContent } from './dashboard-card'
import { useMessages } from '@/i18n/language-context'
import { TREND_MONTHS } from '../dashboard-period'

interface ChartCardProps {
  range: DateRange
  currency: string
  className?: string
}

const CHART_LOADING_CLASS = 'h-64'

export function SpendingByCategoryCard({ range, currency, className }: ChartCardProps) {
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

/** Fed the last six months, whatever the period selector says: it shows the trend. */
export function IncomeExpenseCard({ range, currency, className }: ChartCardProps) {
  const text = useMessages().dashboard.charts
  const title = text.incomeExpense(TREND_MONTHS)
  const timeseries = useMonthlyTimeseries({ ...range, currency })
  return (
    <DashboardCard title={title} className={className}>
      <QueryContent
        query={timeseries}
        loadingLabel={text.incomeExpenseLoading}
        errorMessage={text.incomeExpenseFailed}
        loadingRows={1}
        loadingClassName={CHART_LOADING_CLASS}
      >
        {(data) => (
          <IncomeExpenseChart
            title={title}
            data={toIncomeExpensePeriods(data.points)}
            currency={data.currency}
          />
        )}
      </QueryContent>
    </DashboardCard>
  )
}

export function BalanceTrendCard({ range, currency, className }: ChartCardProps) {
  const text = useMessages().dashboard.charts
  const history = useBalanceHistory({ ...range, currency })
  return (
    <DashboardCard title={text.balance} className={className}>
      <QueryContent
        query={history}
        loadingLabel={text.balanceLoading}
        errorMessage={text.balanceFailed}
        loadingRows={1}
        loadingClassName={CHART_LOADING_CLASS}
      >
        {(data) => (
          <BalanceTrendChart data={toBalancePoints(data.points)} currency={data.currency} />
        )}
      </QueryContent>
    </DashboardCard>
  )
}
