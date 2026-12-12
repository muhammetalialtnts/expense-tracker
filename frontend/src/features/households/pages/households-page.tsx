import { House, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate } from 'react-router'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { useMessages } from '@/i18n/language-context'

import { useHouseholds } from '../api'
import { HouseholdFormDialog } from '../components/household-form-dialog'

/** The person's households. With exactly one there is nothing to choose, so it opens at once. */
export function HouseholdsPage() {
  const { common, households: text } = useMessages()
  const households = useHouseholds()
  const [isCreating, setIsCreating] = useState(false)

  if (households.data?.length === 1 && !isCreating) {
    const [only] = households.data
    if (only) return <Navigate to={`/households/${only.id}`} replace />
  }

  const renderContent = () => {
    if (households.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button
            variant="outline"
            onClick={() => {
              void households.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (households.isPending) {
      return <Skeleton className="h-24" aria-busy="true" aria-label={text.loading} />
    }
    if (households.data.length === 0) {
      return (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <House aria-hidden />
            </EmptyMedia>
            <EmptyTitle>{text.empty.title}</EmptyTitle>
            <EmptyDescription>{text.empty.description}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              onClick={() => {
                setIsCreating(true)
              }}
            >
              <Plus aria-hidden />
              {text.empty.create}
            </Button>
          </EmptyContent>
        </Empty>
      )
    }
    return (
      <ul className="grid gap-3 md:grid-cols-2" aria-label={text.listLabel}>
        {households.data.map((household) => (
          <li key={household.id}>
            <Card>
              <CardContent className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    to={`/households/${household.id}`}
                    className="truncate font-medium underline-offset-4 hover:underline"
                  >
                    {household.name}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {text.members(household.member_count)}
                  </p>
                </div>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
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
          disabled={households.isPending || households.isError}
          onClick={() => {
            setIsCreating(true)
          }}
        >
          <Plus aria-hidden />
          {text.newHousehold}
        </Button>
      </div>
      {renderContent()}
      {isCreating ? (
        <HouseholdFormDialog
          household={null}
          onOpenChange={() => {
            setIsCreating(false)
          }}
        />
      ) : null}
    </div>
  )
}
