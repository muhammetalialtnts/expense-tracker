import { ChevronLeft, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useMessages } from '@/i18n/language-context'
import { ApiError } from '@/lib/api-client'
import { todayInTimeZone } from '@/lib/dates'

import { useHousehold, useHouseholds } from '../api'
import { BalancesSection } from '../components/balances-section'
import { ExpensesSection } from '../components/expenses-section'
import { HouseholdFormDialog } from '../components/household-form-dialog'
import { InvitesSection } from '../components/invites-section'
import { LeaveHouseholdDialog } from '../components/leave-household-dialog'
import { PeopleSection } from '../components/people-section'
import { SettlementsSection } from '../components/settlements-section'
import { HOUSEHOLDS_PATH } from '../invite-link'

type DialogState = 'closed' | 'rename' | 'create' | 'leave'

export function HouseholdPage() {
  const { user } = useAuth()
  const { householdId = '' } = useParams()
  // The page sits behind RequireAuth, so a user is always known here.
  if (!user) return null
  return <HouseholdView householdId={householdId} timeZone={user.timezone} />
}

function HouseholdView({ householdId, timeZone }: { householdId: string; timeZone: string }) {
  const { common, households: text } = useMessages()
  const household = useHousehold(householdId)
  const all = useHouseholds()
  const [dialog, setDialog] = useState<DialogState>('closed')
  const close = () => {
    setDialog('closed')
  }

  if (household.isPending) {
    return <Skeleton className="h-40" aria-busy="true" aria-label={text.loading} />
  }
  if (household.isError) {
    const isMissing = household.error instanceof ApiError && household.error.status === 404
    return (
      <div className="flex flex-col items-start gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {isMissing ? text.page.notFoundTitle : text.title}
        </h1>
        <FormError message={isMissing ? text.page.notFound : text.loadFailed} />
        {isMissing ? (
          <Button asChild variant="outline">
            <Link to={HOUSEHOLDS_PATH}>{text.page.allHouseholds}</Link>
          </Button>
        ) : (
          <Button
            variant="outline"
            onClick={() => {
              void household.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        )}
      </div>
    )
  }

  const { data } = household
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        {(all.data?.length ?? 0) > 1 ? (
          <Link
            to={HOUSEHOLDS_PATH}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            <ChevronLeft className="size-4" aria-hidden />
            {text.page.allHouseholds}
          </Link>
        ) : null}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{data.name}</h1>
            <p className="text-sm text-muted-foreground">{text.page.privacy}</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setDialog('rename')
              }}
            >
              {text.page.rename}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setDialog('create')
              }}
            >
              <Plus aria-hidden />
              {text.newHousehold}
            </Button>
          </div>
        </div>
      </div>

      <BalancesSection household={data} today={todayInTimeZone(timeZone)} />
      <ExpensesSection household={data} />
      <SettlementsSection household={data} />
      <PeopleSection
        household={data}
        onLeave={() => {
          setDialog('leave')
        }}
      />
      <InvitesSection household={data} timeZone={timeZone} />

      {dialog === 'rename' ? <HouseholdFormDialog household={data} onOpenChange={close} /> : null}
      {dialog === 'create' ? <HouseholdFormDialog household={null} onOpenChange={close} /> : null}
      {dialog === 'leave' ? <LeaveHouseholdDialog household={data} onOpenChange={close} /> : null}
    </div>
  )
}
