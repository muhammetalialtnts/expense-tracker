import { PiggyBank, Plus } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'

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
import { toServerFormErrors } from '@/features/auth/form-errors'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { type Category, useCategories } from '@/features/categories/api'
import { getCategoryLabels } from '@/features/transactions/transaction-display'
import { todayInTimeZone } from '@/lib/dates'

import { type Budget, useBudgets, useUpdateBudget } from '../api'
import { getBudgetCategoryOptions } from '../budget-form'
import { formatMonth, monthOfDate, readMonthParam, toMonthSearchParams } from '../budget-month'
import { summarizeBudgets } from '../budget-status'
import { BudgetCard } from '../components/budget-card'
import { BudgetFormDialog } from '../components/budget-form-dialog'
import { BudgetSummary } from '../components/budget-summary'
import { DeleteBudgetDialog } from '../components/delete-budget-dialog'
import { MonthSwitcher } from '../components/month-switcher'
import { currentLocale } from '@/i18n/current'
import { useMessages } from '@/i18n/language-context'

const LOADING_CARD_COUNT = 4

type DialogState =
  | { mode: 'closed' }
  | { mode: 'create' }
  | { mode: 'edit'; budget: Budget }
  | { mode: 'delete'; budget: Budget }

const CLOSED: DialogState = { mode: 'closed' }

export function BudgetsPage() {
  const { user } = useAuth()
  // The page sits behind RequireAuth, so a user is always known here.
  if (!user) return null
  return <BudgetsView timeZone={user.timezone} defaultCurrency={user.default_currency} />
}

interface BudgetsViewProps {
  timeZone: string
  defaultCurrency: string
}

function BudgetsView({ timeZone, defaultCurrency }: BudgetsViewProps) {
  const { common, budgets: text } = useMessages()
  const currentMonth = monthOfDate(todayInTimeZone(timeZone))
  const [searchParams, setSearchParams] = useSearchParams()
  const month = readMonthParam(searchParams, currentMonth)
  const budgets = useBudgets(month)
  const categories = useCategories()
  const [dialog, setDialog] = useState<DialogState>(CLOSED)

  const changeMonth = useCallback(
    (next: string) => {
      setSearchParams(toMonthSearchParams(next, currentMonth))
    },
    [currentMonth, setSearchParams],
  )
  const onEdit = useCallback((budget: Budget) => {
    setDialog({ mode: 'edit', budget })
  }, [])
  const onDelete = useCallback((budget: Budget) => {
    setDialog({ mode: 'delete', budget })
  }, [])
  const { mutate: updateBudget } = useUpdateBudget()
  const onRepeatsChange = useCallback(
    (budget: Budget, repeats: boolean) => {
      updateBudget(
        { id: budget.id, body: { repeats } },
        {
          onSuccess: () => {
            toast.success(repeats ? text.repeatOnToast : text.repeatOffToast)
          },
          onError: (error) => {
            toast.error(toServerFormErrors(error, []).form)
          },
        },
      )
    },
    [updateBudget, text.repeatOnToast, text.repeatOffToast],
  )
  const openCreate = () => {
    setDialog({ mode: 'create' })
  }
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(CLOSED)
  }

  const categoryList = useMemo(() => categories.data ?? [], [categories.data])
  const categoryById = useMemo(
    () => new Map<string, Category>(categoryList.map((category) => [category.id, category])),
    [categoryList],
  )
  const labels = useMemo(() => getCategoryLabels(categoryList), [categoryList])
  const labelOf = useCallback(
    (id: string) => labels.get(id) ?? text.deletedCategory,
    [labels, text.deletedCategory],
  )
  // "Food › Groceries" right after "Food", as on the categories page.
  const rows = useMemo(
    () =>
      [...(budgets.data ?? [])].sort((a, b) =>
        labelOf(a.category_id).localeCompare(labelOf(b.category_id), currentLocale()),
      ),
    [budgets.data, labelOf],
  )
  const categoryOptions = useMemo(
    () => getBudgetCategoryOptions(categoryList, new Set(rows.map((budget) => budget.category_id))),
    [categoryList, rows],
  )
  const hasExpenseCategory = categoryList.some((category) => category.kind === 'expense')

  const isLoading = budgets.isPending || categories.isPending
  const isError = budgets.isError || categories.isError
  const retry = () => {
    void budgets.refetch()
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
        <div className="grid gap-3 md:grid-cols-2" aria-busy="true" aria-label={text.loading}>
          {Array.from({ length: LOADING_CARD_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-32" />
          ))}
        </div>
      )
    }
    if (rows.length === 0) {
      return (
        <EmptyState monthName={formatMonth(month)} canAdd={hasExpenseCategory} onAdd={openCreate} />
      )
    }
    return (
      <div className="flex flex-col gap-4">
        <BudgetSummary summaries={summarizeBudgets(rows)} />
        <ul
          className="grid gap-3 md:grid-cols-2"
          aria-label={text.listLabel(formatMonth(month))}
          aria-busy={budgets.isPlaceholderData}
        >
          {rows.map((budget) => (
            <BudgetCard
              key={budget.id}
              budget={budget}
              category={categoryById.get(budget.category_id)}
              label={labelOf(budget.category_id)}
              onEdit={onEdit}
              onDelete={onDelete}
              onRepeatsChange={onRepeatsChange}
            />
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{text.title}</h1>
          <p className="text-muted-foreground">{text.description}</p>
        </div>
        <Button
          // While another month loads, the shown budgets (and so the free categories) are stale.
          disabled={isLoading || isError || budgets.isPlaceholderData || !hasExpenseCategory}
          onClick={openCreate}
        >
          <Plus aria-hidden />
          {text.newBudget}
        </Button>
      </div>

      <MonthSwitcher month={month} currentMonth={currentMonth} onChange={changeMonth} />
      {/* "YYYY-MM" compares correctly as a string. */}
      {month > currentMonth ? (
        <p className="text-sm text-muted-foreground">{text.futureMonth}</p>
      ) : null}

      {renderContent()}

      {dialog.mode === 'create' || dialog.mode === 'edit' ? (
        <BudgetFormDialog
          key={dialog.mode === 'edit' ? dialog.budget.id : `new-${month}`}
          budget={dialog.mode === 'edit' ? dialog.budget : null}
          categoryLabel={dialog.mode === 'edit' ? labelOf(dialog.budget.category_id) : ''}
          month={month}
          categoryOptions={categoryOptions}
          defaultCurrency={defaultCurrency}
          onOpenChange={closeDialog}
        />
      ) : null}
      {dialog.mode === 'delete' ? (
        <DeleteBudgetDialog
          key={dialog.budget.id}
          budget={dialog.budget}
          categoryLabel={labelOf(dialog.budget.category_id)}
          onOpenChange={closeDialog}
        />
      ) : null}
    </div>
  )
}

interface EmptyStateProps {
  monthName: string
  canAdd: boolean
  onAdd: () => void
}

function EmptyState({ monthName, canAdd, onAdd }: EmptyStateProps) {
  const { empty } = useMessages().budgets
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PiggyBank aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{empty.title(monthName)}</EmptyTitle>
        <EmptyDescription>{canAdd ? empty.description : empty.needsCategory}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {canAdd ? (
          <Button onClick={onAdd}>
            <Plus aria-hidden />
            {empty.add}
          </Button>
        ) : (
          <Button asChild>
            <Link to="/categories">{empty.goToCategories}</Link>
          </Button>
        )}
      </EmptyContent>
    </Empty>
  )
}
