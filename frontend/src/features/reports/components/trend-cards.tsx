import { BalanceTrendChart } from '@/components/charts/balance-trend-chart'
import { IncomeExpenseChart } from '@/components/charts/income-expense-chart'
import { useBalanceHistory, useMonthlyTimeseries } from '@/features/dashboard/api'
import { toBalancePoints, toIncomeExpensePeriods } from '@/features/dashboard/chart-data'
import { DashboardCard, QueryContent } from '@/features/dashboard/components/dashboard-card'
import { type DateRange, TREND_MONTHS } from '@/features/dashboard/dashboard-period'
import { useMessages } from '@/i18n/language-context'

interface ChartCardProps {
  range: DateRange
  currency: string
  /** One approximate total in `currency` (the default currency) instead of `currency` only. */
  convert: boolean
  className?: string
}

const CHART_LOADING_CLASS = 'h-64'

/** Fed the last six months, whatever the report's date range is: it shows the trend. */
export function IncomeExpenseCard({ range, currency, convert, className }: ChartCardProps) {
  const text = useMessages().reports.trends
  const title = text.incomeExpense(TREND_MONTHS)
  const timeseries = useMonthlyTimeseries({ ...range, currency, convert })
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
            isApproximate={convert}
          />
        )}
      </QueryContent>
    </DashboardCard>
  )
}

export function BalanceTrendCard({ range, currency, convert, className }: ChartCardProps) {
  const text = useMessages().reports.trends
  const history = useBalanceHistory({ ...range, currency, convert })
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
          <BalanceTrendChart
            data={toBalancePoints(data.points)}
            currency={data.currency}
            isApproximate={convert}
          />
        )}
      </QueryContent>
    </DashboardCard>
  )
}
