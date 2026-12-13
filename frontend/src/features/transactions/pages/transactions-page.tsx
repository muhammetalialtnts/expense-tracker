import { ArrowLeftRight, Plus, Search, Tags } from 'lucide-react'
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
import { useIsAiOn } from '@/features/ai/api'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useCategories } from '@/features/categories/api'
import { QuickEntry } from '@/features/entry-suggestions/components/quick-entry'
import type { Prefill } from '@/features/entry-suggestions/prefill'
import { SemanticSearchDialog } from '@/features/semantic-search/components/semantic-search-dialog'
import { useTags } from '@/features/tags/api'
import { ManageTagsDialog } from '@/features/tags/components/manage-tags-dialog'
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
import { useMessages } from '@/i18n/language-context'

const LOADING_ROW_COUNT = 5
/** Accounts and categories are needed to show names, including archived accounts' old entries. */
const INCLUDE_ARCHIVED = true

type DialogState =
  | { mode: 'closed' }
  | { mode: 'create'; prefill?: Prefill }
  | { mode: 'edit'; transaction: Transaction }
  | { mode: 'delete'; transaction: Transaction }
  | { mode: 'tags' }
  | { mode: 'search' }

const CLOSED: DialogState = { mode: 'closed' }

export function TransactionsPage() {
  const { user } = useAuth()
  const { common, tags: tagText, transactions: text, semanticSearch: searchText } = useMessages()
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => parseTransactionFilters(searchParams), [searchParams])
  const transactions = useTransactions(filters)
  const accounts = useAccounts(INCLUDE_ARCHIVED)
  const categories = useCategories()
  // Tags only feed the filter, so a failure to load them does not block the list.
  const tags = useTags()
  const isAiOn = useIsAiOn()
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
  const tagList = useMemo(() => tags.data ?? [], [tags.data])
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
          <FormError message={text.loadFailed} />
          <Button variant="outline" onClick={retry}>
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (isLoading) {
      return (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label={text.loading}>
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
          <h1 className="text-2xl font-semibold tracking-tight">{text.title}</h1>
          <p className="text-muted-foreground">{text.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAiOn ? (
            <Button
              variant="outline"
              disabled={isLoading}
              onClick={() => {
                setDialog({ mode: 'search' })
              }}
            >
              <Search aria-hidden />
              {searchText.button}
            </Button>
          ) : null}
          <Button
            variant="outline"
            onClick={() => {
              setDialog({ mode: 'tags' })
            }}
          >
            <Tags aria-hidden />
            {tagText.manage.button}
          </Button>
          <Button
            disabled={isLoading || !hasActiveAccount}
            onClick={() => {
              setDialog({ mode: 'create' })
            }}
          >
            <Plus aria-hidden />
            {text.newTransaction}
          </Button>
        </div>
      </div>

      {isAiOn && !isLoading && hasActiveAccount ? (
        <QuickEntry
          accounts={accountList}
          categories={categoryList}
          today={today}
          onFilled={(prefill) => {
            setDialog({ mode: 'create', prefill })
          }}
        />
      ) : null}

      <FilterBar
        filters={filters}
        accounts={accountList}
        categories={categoryList}
        tags={tagList}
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
          prefill={dialog.mode === 'create' ? dialog.prefill : null}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'search' ? (
        <SemanticSearchDialog onOpenChange={closeDialog} onOpenTransaction={onEdit} />
      ) : null}
      {dialog.mode === 'tags' ? <ManageTagsDialog onOpenChange={closeDialog} /> : null}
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
  const { empty, filters } = useMessages().transactions
  if (filtered) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>{empty.filteredTitle}</EmptyTitle>
          <EmptyDescription>{empty.filteredDescription}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={onClear}>
            {filters.clear}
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
            <Link to="/accounts">{empty.goToAccounts}</Link>
          </Button>
        )}
      </EmptyContent>
    </Empty>
  )
}
