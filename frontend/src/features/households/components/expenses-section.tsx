import { useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { PaginationBar } from '@/features/transactions/components/pagination-bar'
import { useMessages } from '@/i18n/language-context'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import type { HouseholdDetail } from '../api'
import { LEDGER_PAGE_SIZE, type SharedExpense, useSharedExpenses } from '../ledger-api'
import { useMemberNames } from '../use-member-names'

interface ExpensesSectionProps {
  household: HouseholdDetail
}

/** The expenses split with the household, newest first, with a way to see everyone's shares. */
export function ExpensesSection({ household }: ExpensesSectionProps) {
  const { common, households } = useMessages()
  const text = households.expenses
  const [page, setPage] = useState(1)
  const expenses = useSharedExpenses(household.id, page)
  const { nameOf } = useMemberNames(household.members)

  const renderContent = () => {
    if (expenses.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button
            variant="outline"
            onClick={() => {
              void expenses.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (expenses.isPending) {
      return <Skeleton className="h-24" aria-busy="true" aria-label={text.loading} />
    }
    if (expenses.data.meta.total === 0) {
      return <p className="text-sm text-muted-foreground">{text.empty}</p>
    }
    return (
      <>
        <ul className="flex flex-col divide-y rounded-lg border" aria-label={text.listLabel}>
          {expenses.data.data.map((expense) => (
            <ExpenseRow
              key={expense.id}
              expense={expense}
              myMemberId={household.my_member_id}
              nameOf={nameOf}
            />
          ))}
        </ul>
        <PaginationBar
          page={page}
          pageSize={LEDGER_PAGE_SIZE}
          total={expenses.data.meta.total}
          onPageChange={setPage}
        />
      </>
    )
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="expenses-title">
      <h2 id="expenses-title" className="text-lg font-semibold">
        {text.title}
      </h2>
      {renderContent()}
    </section>
  )
}

interface ExpenseRowProps {
  expense: SharedExpense
  myMemberId: string
  nameOf: (memberId: string) => string
}

function ExpenseRow({ expense, myMemberId, nameOf }: ExpenseRowProps) {
  const text = useMessages().households.expenses
  const [isOpen, setIsOpen] = useState(false)
  const myShare = expense.shares.find((share) => share.member_id === myMemberId)
  const sharesId = `shares-${expense.id}`

  return (
    <li className="flex flex-col gap-2 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="min-w-0 font-medium break-words">{expense.description}</p>
        <p className="font-medium tabular-nums">
          {formatMoney(expense.amount_minor, expense.currency)}
        </p>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <p>
          {formatIsoDate(expense.occurred_on)} · {text.paidBy(nameOf(expense.payer_member_id))}
        </p>
        <p>
          {myShare
            ? text.yourShare(formatMoney(myShare.amount_minor, expense.currency))
            : text.notInvolved}
        </p>
      </div>
      <Button
        variant="link"
        size="sm"
        className="h-auto self-start p-0"
        aria-expanded={isOpen}
        aria-controls={sharesId}
        onClick={() => {
          setIsOpen((open) => !open)
        }}
      >
        {isOpen ? text.hideShares : text.showShares}
      </Button>
      {isOpen ? (
        <ul
          id={sharesId}
          className="flex flex-col gap-1 text-sm"
          aria-label={text.sharesLabel(expense.description)}
        >
          {expense.shares.map((share) => (
            <li key={share.member_id} className="flex justify-between gap-4">
              <span>{nameOf(share.member_id)}</span>
              <span className="tabular-nums">
                {formatMoney(share.amount_minor, expense.currency)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}
