import { BalanceTrendChart } from '@/components/charts/balance-trend-chart'
import { CategorySpendingChart } from '@/components/charts/category-spending-chart'
import { IncomeExpenseChart } from '@/components/charts/income-expense-chart'

import { useBalanceHistory, useMonthlyTimeseries, useSpendingByCategory } from '../api'
import { toBalancePoints, toCategorySpending, toIncomeExpensePeriods } from '../chart-data'
import type { DateRange } from '../dashboard-period'
import { DashboardCard, QueryContent } from './dashboard-card'

interface ChartCardProps {
  range: DateRange
  currency: string
  className?: string
}

const CHART_LOADING_CLASS = 'h-64'
const INCOME_EXPENSE_TITLE = 'Income vs expense (6 months)'

export function SpendingByCategoryCard({ range, currency, className }: ChartCardProps) {
  const spending = useSpendingByCategory({ ...range, currency })
  return (
    <DashboardCard title="Spending by category" className={className}>
      <QueryContent
        query={spending}
        loadingLabel="Loading spending by category"
        errorMessage="Could not load spending by category."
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
  const timeseries = useMonthlyTimeseries({ ...range, currency })
  return (
    <DashboardCard title={INCOME_EXPENSE_TITLE} className={className}>
      <QueryContent
        query={timeseries}
        loadingLabel="Loading income vs expense"
        errorMessage="Could not load income vs expense."
        loadingRows={1}
        loadingClassName={CHART_LOADING_CLASS}
      >
        {(data) => (
          <IncomeExpenseChart
            title={INCOME_EXPENSE_TITLE}
            data={toIncomeExpensePeriods(data.points)}
            currency={data.currency}
          />
        )}
      </QueryContent>
    </DashboardCard>
  )
}

export function BalanceTrendCard({ range, currency, className }: ChartCardProps) {
  const history = useBalanceHistory({ ...range, currency })
  return (
    <DashboardCard title="Balance trend" className={className}>
      <QueryContent
        query={history}
        loadingLabel="Loading balance trend"
        errorMessage="Could not load your balance trend."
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
