import { CreditCard, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { CategorySpendingChart } from '@/components/charts/category-spending-chart'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { ConversionStatus } from '@/features/exchange-rates/components/conversion-status'
import { CurrencyViewSwitch } from '@/features/exchange-rates/components/currency-view-switch'
import { cannotShowTotal } from '@/features/exchange-rates/conversion'
import { useCurrencyView } from '@/features/exchange-rates/currency-view'
import { type Account, useAccounts } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { type Category, useCategories } from '@/features/categories/api'
import {
  CardError,
  CardLoading,
  DashboardCard,
} from '@/features/dashboard/components/dashboard-card'
import { useRecurringPayments } from '@/features/recurring/api'
import { RecurringPaymentList } from '@/features/recurring/components/recurring-payment-list'
import { useMessages } from '@/i18n/language-context'
import { todayInTimeZone } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import type { Conversion } from '@/features/exchange-rates/conversion'
import { type CurrencyCost, useSubscriptionSummary } from '../api'
import { CostCards } from '../components/cost-cards'
import { RenewalsCard } from '../components/renewals-card'
import { SubscriptionDialog } from '../components/subscription-dialog'
import {
  type CurrentSubscription,
  isPlainMonthly,
  sortTotals,
  toCategoryCosts,
  toCurrentSubscriptions,
} from '../subscription-summary'

/** Archived accounts' names are still needed for subscriptions that use them. */
const INCLUDE_ARCHIVED = true
const LOADING_CLASS = 'h-28'

/** What the subscriptions cost each month, where it goes and what renews next. */
export function SubscriptionsPage() {
  const { subscriptions: text } = useMessages()
  const { user } = useAuth()
  const defaultCurrency = user?.default_currency ?? ''
  const { isConverted } = useCurrencyView(defaultCurrency)
  const summary = useSubscriptionSummary(isConverted, defaultCurrency)
  const payments = useRecurringPayments()
  const accounts = useAccounts(INCLUDE_ARCHIVED)
  const categories = useCategories()
  const [isAdding, setIsAdding] = useState(false)

  // Rendered under RequireAuth, so the user is known; this only narrows the type.
  if (!user) return null

  const queries = [summary, payments, accounts, categories]
  const accountList = accounts.data?.data ?? []
  const hasActiveAccount = accountList.some((account) => !account.is_archived)
  const today = todayInTimeZone(user.timezone)
  const openDialog = () => {
    setIsAdding(true)
  }

  const renderContent = () => {
    if (queries.some((query) => query.isError)) {
      return (
        <CardError
          message={text.page.loadFailed}
          onRetry={() => {
            for (const query of queries) void query.refetch()
          }}
        />
      )
    }
    if (!summary.data || !payments.data || !accounts.data || !categories.data) {
      return <CardLoading label={text.page.loading} className={LOADING_CLASS} />
    }
    const subscriptions = toCurrentSubscriptions(summary.data, payments.data)
    if (subscriptions.length === 0) {
      return <EmptyState hasAccount={hasActiveAccount} onAdd={openDialog} />
    }
    const { conversion } = summary.data
    return (
      <Overview
        conversion={isConverted ? conversion : null}
        totals={sortTotals(summary.data.totals, user.default_currency)}
        subscriptions={subscriptions}
        accounts={accountList}
        categories={categories.data}
        defaultCurrency={user.default_currency}
        today={today}
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{text.page.title}</h1>
          <p className="text-muted-foreground">{text.page.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CurrencyViewSwitch defaultCurrency={defaultCurrency} />
          <Button disabled={!hasActiveAccount} onClick={openDialog}>
            <Plus aria-hidden />
            {text.add}
          </Button>
        </div>
      </div>
      {renderContent()}
      {isAdding ? (
        <SubscriptionDialog accounts={accountList} today={today} onOpenChange={setIsAdding} />
      ) : null}
    </div>
  )
}

interface OverviewProps {
  /** Set in the one-total view: how the totals were converted. */
  conversion: Conversion | null
  totals: readonly CurrencyCost[]
  subscriptions: readonly CurrentSubscription[]
  accounts: readonly Account[]
  categories: readonly Category[]
  defaultCurrency: string
  today: string
}

function Overview({
  conversion,
  totals,
  subscriptions,
  accounts,
  categories,
  defaultCurrency,
  today,
}: OverviewProps) {
  const { recurring, subscriptions: text } = useMessages()
  const monthlyById = new Map(
    subscriptions.map(({ payment, monthlyMinor }) => [payment.id, monthlyMinor]),
  )
  // Without rates only the totals go: the renewals and the list show the real amounts.
  const isTotalMissing = cannotShowTotal(conversion, totals.length > 0)
  return (
    <>
      {conversion ? (
        <ConversionStatus
          conversion={conversion}
          currency={defaultCurrency}
          isTotalMissing={isTotalMissing}
        />
      ) : null}
      {isTotalMissing ? null : (
        <CostCards
          totals={totals}
          defaultCurrency={defaultCurrency}
          isApproximate={conversion !== null}
        />
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {isTotalMissing ? null : (
          <DashboardCard title={text.page.byCategory}>
            {totals.length === 0 ? (
              <p className="text-sm text-muted-foreground">{text.page.allPaused}</p>
            ) : (
              <div className="flex flex-col gap-6">
                {totals.map((total) => (
                  <CategorySpendingChart
                    key={total.currency}
                    title={text.page.byCategoryIn(total.currency)}
                    data={toCategoryCosts(total, categories, recurring.unknown)}
                    currency={total.currency}
                    isApproximate={conversion !== null}
                  />
                ))}
              </div>
            )}
          </DashboardCard>
        )}
        <RenewalsCard subscriptionIds={new Set(monthlyById.keys())} />
      </div>
      <DashboardCard title={text.page.list}>
        <p className="text-sm text-muted-foreground">{text.page.listHint}</p>
        <RecurringPaymentList
          payments={subscriptions.map(({ payment }) => payment)}
          accounts={accounts}
          categories={categories}
          today={today}
          label={text.page.list}
          getNote={(payment) => {
            const monthlyMinor = monthlyById.get(payment.id)
            if (monthlyMinor === undefined || isPlainMonthly(payment)) return undefined
            return text.page.perMonth(formatMoney(monthlyMinor, payment.currency))
          }}
        />
      </DashboardCard>
    </>
  )
}

interface EmptyStateProps {
  hasAccount: boolean
  onAdd: () => void
}

function EmptyState({ hasAccount, onAdd }: EmptyStateProps) {
  const { recurring, subscriptions } = useMessages()
  const { empty } = subscriptions.page
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CreditCard aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{empty.title}</EmptyTitle>
        <EmptyDescription>{hasAccount ? empty.description : empty.needsAccount}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {hasAccount ? (
          <Button onClick={onAdd}>
            <Plus aria-hidden />
            {empty.addFirst}
          </Button>
        ) : (
          <Button asChild>
            <Link to="/accounts">{recurring.empty.goToAccounts}</Link>
          </Button>
        )}
      </EmptyContent>
    </Empty>
  )
}
