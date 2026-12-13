import { useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMessages } from '@/i18n/language-context'
import { formatMoney } from '@/lib/money'

import type { HouseholdDetail } from '../api'
import { type BalanceLine, buildBalanceLines } from '../balance-lines'
import { useBalances } from '../ledger-api'
import type { Payment } from '../settle-form'
import { useMemberNames } from '../use-member-names'
import { SettleDialog } from './settle-dialog'

interface BalancesSectionProps {
  household: HouseholdDetail
  today: string
}

/** Who owes whom, first on the page: the person's own debts, then those between others. */
export function BalancesSection({ household, today }: BalancesSectionProps) {
  const { common, households } = useMessages()
  const text = households.balances
  const balances = useBalances(household.id)
  const { nameOf } = useMemberNames(household.members)
  const [payment, setPayment] = useState<Payment | null>(null)

  const sentence = (line: BalanceLine): string => {
    switch (line.kind) {
      case 'you_owe':
        return text.youOwe(nameOf(line.otherId), formatMoney(line.amountMinor, line.currency))
      case 'owes_you':
        return text.owesYou(nameOf(line.otherId), formatMoney(line.amountMinor, line.currency))
      case 'between':
        return text.between(
          nameOf(line.fromId),
          nameOf(line.toId),
          formatMoney(line.amountMinor, line.currency),
        )
      case 'square':
        return line.currency === null ? text.square : text.squareIn(line.currency)
    }
  }

  const renderLines = () => {
    if (balances.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button
            variant="outline"
            onClick={() => {
              void balances.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (balances.isPending) {
      return <Skeleton className="h-16" aria-busy="true" aria-label={text.loading} />
    }
    const lines = buildBalanceLines(balances.data, household.my_member_id)
    return (
      <>
        <ul className="flex flex-col gap-2">
          {lines.mine.map((line, index) => (
            <li key={index} className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg">{sentence(line)}</p>
              {line.kind === 'you_owe' || line.kind === 'owes_you' ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPayment(toPayment(line, household.my_member_id))
                  }}
                >
                  {text.settle}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {lines.others.length > 0 ? (
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium text-muted-foreground">{text.others}</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {lines.others.map((line, index) => (
                <li key={index}>{sentence(line)}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </>
    )
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="balances-title">
      <h2 id="balances-title" className="text-lg font-semibold">
        {text.title}
      </h2>
      {renderLines()}
      {payment ? (
        <SettleDialog
          householdId={household.id}
          payment={payment}
          isPaying={payment.fromId === household.my_member_id}
          fromName={nameOf(payment.fromId)}
          toName={nameOf(payment.toId)}
          today={today}
          onOpenChange={() => {
            setPayment(null)
          }}
        />
      ) : null}
    </section>
  )
}

function toPayment(line: BalanceLine, myMemberId: string): Payment | null {
  if (line.kind === 'you_owe') {
    return {
      fromId: myMemberId,
      toId: line.otherId,
      currency: line.currency,
      amountMinor: line.amountMinor,
    }
  }
  if (line.kind === 'owes_you') {
    return {
      fromId: line.otherId,
      toId: myMemberId,
      currency: line.currency,
      amountMinor: line.amountMinor,
    }
  }
  return null
}
