import { ArrowLeftRight, Plus } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccounts } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useCategories } from '@/features/categories/api'
import { todayInTimeZone } from '@/lib/dates'

import { type Transaction, TRANSACTIONS_PAGE_SIZE, useTransactions } from '../api'
import { DeleteTransactionDialog } from '../components/delete-transaction-dialog'
import { FilterBar } from '../components/filter-bar'
import { PaginationBar } from '../components/pagination-bar'
import { TransactionFormDialog } from '../components/transaction-form-dialog'
import { TransactionsTable } from '../components/transactions-table'
import { getCategoryLabels } from '../transaction-display'
import {
  changeFilters,
  clearFilters,
  hasActiveFilters,
  nextSort,
  parseTransactionFilters,
  toSearchParams,
  type TransactionFilters,
} from '../transaction-filters'

const LOADING_ROW_COUNT = 5
/** Accounts and categories are needed to show names, including archived accounts' old entries. */
const INCLUDE_ARCHIVED = true

type DialogState =
  | { mode: 'closed' }
  | { mode: 'create' }
  | { mode: 'edit'; transaction: Transaction }
  | { mode: 'delete'; transaction: Transaction }

const CLOSED: DialogState = { mode: 'closed' }

export function TransactionsPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => parseTransactionFilters(searchParams), [searchParams])
  const transactions = useTransactions(filters)
  const accounts = useAccounts(INCLUDE_ARCHIVED)
  const categories = useCategories()
  const [dialog, setDialog] = useState<DialogState>(CLOSED)

  const applyFilters = useCallback(
    (next: TransactionFilters, { replace = false } = {}) => {
      setSearchParams(toSearchParams(next), { replace })
    },
    [setSearchParams],
  )
  const onFilterChange = useCallback(
    (change: Parameters<typeof changeFilters>[1]) => {
      // Typing a search shouldn't add a history entry per pause.
      applyFilters(changeFilters(filters, change), { replace: 'search' in change })
    },
    [applyFilters, filters],
  )
  const onSort = useCallback(
    (column: 'occurred_on' | 'amount') => {
      applyFilters(changeFilters(filters, { sort: nextSort(filters.sort, column) }))
    },
    [applyFilters, filters],
  )
  const onEdit = useCallback((transaction: Transaction) => {
    setDialog({ mode: 'edit', transaction })
  }, [])
  const onDelete = useCallback((transaction: Transaction) => {
    setDialog({ mode: 'delete', transaction })
  }, [])
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(CLOSED)
  }

  const accountList = useMemo(() => accounts.data?.data ?? [], [accounts.data])
  const categoryList = useMemo(() => categories.data ?? [], [categories.data])
  const accountNames = useMemo(
    () => new Map(accountList.map((account) => [account.id, account.name])),
    [accountList],
  )
  const categoryLabels = useMemo(() => getCategoryLabels(categoryList), [categoryList])
  const hasActiveAccount = accountList.some((account) => !account.is_archived)

  const isLoading = transactions.isPending || accounts.isPending || categories.isPending
  const isError = transactions.isError || accounts.isError || categories.isError
  const retry = () => {
    void transactions.refetch()
    void accounts.refetch()
    void categories.refetch()
  }

  const renderContent = () => {
    if (isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message="Could not load your transactions." />
          <Button variant="outline" onClick={retry}>
            Try again
          </Button>
        </div>
      )
    }
    if (isLoading) {
      return (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading transactions">
          {Array.from({ length: LOADING_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-10" />
          ))}
        </div>
      )
    }
    const { data: rows, meta } = transactions.data
    if (rows.length === 0) {
      return (
        <EmptyState
          filtered={hasActiveFilters(filters) || filters.page > 1}
          hasAccount={hasActiveAccount}
          onAdd={() => {
            setDialog({ mode: 'create' })
          }}
          onClear={() => {
            applyFilters(clearFilters(filters))
          }}
        />
      )
    }
    return (
      <div className="flex flex-col gap-3">
        <TransactionsTable
          transactions={rows}
          accountNames={accountNames}
          categoryLabels={categoryLabels}
          sort={filters.sort}
          onSort={onSort}
          onEdit={onEdit}
          onDelete={onDelete}
        />
        <PaginationBar
          page={meta.page}
          pageSize={TRANSACTIONS_PAGE_SIZE}
          total={meta.total}
          onPageChange={(page) => {
            applyFilters({ ...filters, page })
          }}
        />
      </div>
    )
  }

  const today = user ? todayInTimeZone(user.timezone) : ''

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Transactions</h1>
          <p className="text-muted-foreground">Everything you spent, earned and moved.</p>
        </div>
        <Button
          disabled={isLoading || !hasActiveAccount}
          onClick={() => {
            setDialog({ mode: 'create' })
          }}
        >
          <Plus aria-hidden />
          New transaction
        </Button>
      </div>

      <FilterBar
        filters={filters}
        accounts={accountList}
        categories={categoryList}
        onChange={onFilterChange}
        onClear={() => {
          applyFilters(clearFilters(filters))
        }}
      />

      {renderContent()}

      {dialog.mode === 'create' || dialog.mode === 'edit' ? (
        <TransactionFormDialog
          key={dialog.mode === 'edit' ? dialog.transaction.id : 'new'}
          transaction={dialog.mode === 'edit' ? dialog.transaction : null}
          accounts={accountList}
          categories={categoryList}
          today={today}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'delete' ? (
        <DeleteTransactionDialog
          key={dialog.transaction.id}
          transaction={dialog.transaction}
          onOpenChange={closeDialog}
        />
      ) : null}
    </div>
  )
}

interface EmptyStateProps {
  filtered: boolean
  hasAccount: boolean
  onAdd: () => void
  onClear: () => void
}

function EmptyState({ filtered, hasAccount, onAdd, onClear }: EmptyStateProps) {
  if (filtered) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>No matching transactions</EmptyTitle>
          <EmptyDescription>Try other filters, or clear them to see everything.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={onClear}>
            Clear filters
          </Button>
        </EmptyContent>
      </Empty>
    )
  }
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ArrowLeftRight aria-hidden />
        </EmptyMedia>
        <EmptyTitle>No transactions yet</EmptyTitle>
        <EmptyDescription>
          {hasAccount
            ? 'Add what you spend and earn to see where your money goes.'
            : 'Add an account first; every transaction belongs to one.'}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {hasAccount ? (
          <Button onClick={onAdd}>
            <Plus aria-hidden />
            Add your first transaction
          </Button>
        ) : (
          <Button asChild>
            <Link to="/accounts">Go to accounts</Link>
          </Button>
        )}
      </EmptyContent>
    </Empty>
  )
}
