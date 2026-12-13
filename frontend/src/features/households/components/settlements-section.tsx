import { Trash2 } from 'lucide-react'
import { useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { PaginationBar } from '@/features/transactions/components/pagination-bar'
import { useMessages } from '@/i18n/language-context'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import type { HouseholdDetail } from '../api'
import { LEDGER_PAGE_SIZE, type Settlement, useSettlements } from '../ledger-api'
import type { Payment } from '../settle-form'
import { useMemberNames } from '../use-member-names'
import { DeleteSettlementDialog } from './delete-settlement-dialog'
import { SettleDialog } from './settle-dialog'

interface SettlementsSectionProps {
  household: HouseholdDetail
}

/**
 * Payments members recorded between themselves. Only the one who recorded a payment can delete it;
 * the other person can put it in an account of their own.
 */
export function SettlementsSection({ household }: SettlementsSectionProps) {
  const { common, households } = useMessages()
  const text = households.settlements
  const [page, setPage] = useState(1)
  const settlements = useSettlements(household.id, page)
  const { nameOf } = useMemberNames(household.members)
  const [toAdd, setToAdd] = useState<Settlement | null>(null)
  const [toDelete, setToDelete] = useState<Settlement | null>(null)

  const renderContent = () => {
    if (settlements.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button
            variant="outline"
            onClick={() => {
              void settlements.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (settlements.isPending) {
      return <Skeleton className="h-16" aria-busy="true" aria-label={text.loading} />
    }
    if (settlements.data.meta.total === 0) {
      return <p className="text-sm text-muted-foreground">{text.empty}</p>
    }
    return (
      <>
        <ul className="flex flex-col divide-y rounded-lg border" aria-label={text.listLabel}>
          {settlements.data.data.map((settlement) => {
            const summary = text.row(
              nameOf(settlement.from_member_id),
              nameOf(settlement.to_member_id),
            )
            const label = `${formatMoney(settlement.amount_minor, settlement.currency)}, ${summary}`
            return (
              <li
                key={settlement.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="min-w-0">
                  <p className="font-medium tabular-nums">
                    {formatMoney(settlement.amount_minor, settlement.currency)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {summary} · {formatIsoDate(settlement.occurred_on)}
                    {settlement.is_in_my_account ? ` · ${text.inMyAccount}` : null}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {settlement.can_add_to_account ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={text.addLabel(label)}
                      onClick={() => {
                        setToAdd(settlement)
                      }}
                    >
                      {text.addToAccount}
                    </Button>
                  ) : null}
                  {settlement.recorded_by_member_id === household.my_member_id ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={text.deleteLabel(label)}
                      onClick={() => {
                        setToDelete(settlement)
                      }}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
        <PaginationBar
          page={page}
          pageSize={LEDGER_PAGE_SIZE}
          total={settlements.data.meta.total}
          onPageChange={setPage}
        />
      </>
    )
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="settlements-title">
      <h2 id="settlements-title" className="text-lg font-semibold">
        {text.title}
      </h2>
      {renderContent()}
      {toAdd ? (
        <SettleDialog
          householdId={household.id}
          settlementId={toAdd.id}
          payment={toPayment(toAdd)}
          isPaying={toAdd.from_member_id === household.my_member_id}
          fromName={nameOf(toAdd.from_member_id)}
          toName={nameOf(toAdd.to_member_id)}
          today={toAdd.occurred_on}
          onOpenChange={() => {
            setToAdd(null)
          }}
        />
      ) : null}
      {toDelete ? (
        <DeleteSettlementDialog
          householdId={household.id}
          settlement={toDelete}
          fromName={nameOf(toDelete.from_member_id)}
          toName={nameOf(toDelete.to_member_id)}
          onOpenChange={() => {
            setToDelete(null)
          }}
        />
      ) : null}
    </section>
  )
}

function toPayment(settlement: Settlement): Payment {
  return {
    fromId: settlement.from_member_id,
    toId: settlement.to_member_id,
    currency: settlement.currency,
    amountMinor: settlement.amount_minor,
  }
}
