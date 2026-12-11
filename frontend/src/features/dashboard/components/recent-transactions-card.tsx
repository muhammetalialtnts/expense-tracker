import { ArrowLeftRight } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { useCategories } from '@/features/categories/api'
import type { Transaction } from '@/features/transactions/api'
import {
  formatTransactionAmount,
  getCategoryLabels,
  TYPE_LABELS,
} from '@/features/transactions/transaction-display'
import { formatIsoDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

import { useRecentTransactions } from '../api'
import { CardError, CardLoading, DashboardCard } from './dashboard-card'

interface RecentTransactionsCardProps {
  className?: string
}

export function RecentTransactionsCard({ className }: RecentTransactionsCardProps) {
  const transactions = useRecentTransactions()
  const categories = useCategories()

  const renderContent = () => {
    if (transactions.isError || categories.isError) {
      return (
        <CardError
          message="Could not load your recent transactions."
          onRetry={() => {
            void transactions.refetch()
            void categories.refetch()
          }}
        />
      )
    }
    if (transactions.isPending || categories.isPending) {
      return <CardLoading label="Loading recent transactions" />
    }
    if (transactions.data.data.length === 0) return <NoTransactions />
    return (
      <TransactionList
        transactions={transactions.data.data}
        categoryLabels={getCategoryLabels(categories.data)}
      />
    )
  }

  return (
    <DashboardCard
      title="Recent transactions"
      link={{ to: '/transactions', label: 'All transactions' }}
      className={className}
    >
      {renderContent()}
    </DashboardCard>
  )
}

function NoTransactions() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ArrowLeftRight aria-hidden />
        </EmptyMedia>
        <EmptyTitle>No transactions yet</EmptyTitle>
        <EmptyDescription>What you spend and earn shows up here.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline" size="sm">
          <Link to="/transactions">Add a transaction</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}

interface TransactionListProps {
  transactions: readonly Transaction[]
  categoryLabels: ReadonlyMap<string, string>
}

function TransactionList({ transactions, categoryLabels }: TransactionListProps) {
  return (
    <ul className="divide-y">
      {transactions.map((transaction) => {
        const categoryLabel = transaction.category_id
          ? categoryLabels.get(transaction.category_id)
          : undefined
        const kindLabel = categoryLabel ?? TYPE_LABELS[transaction.type]
        return (
          <li key={transaction.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{transaction.payee ?? kindLabel}</p>
              <p className="truncate text-sm text-muted-foreground">
                {formatIsoDate(transaction.occurred_on)}
                {transaction.payee ? ` · ${kindLabel}` : null}
              </p>
            </div>
            <span
              className={cn(
                'shrink-0 font-medium tabular-nums',
                transaction.type === 'income' && 'text-emerald-700 dark:text-emerald-400',
              )}
            >
              {formatTransactionAmount(transaction)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
