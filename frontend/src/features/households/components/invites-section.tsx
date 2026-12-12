import { useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMessages } from '@/i18n/language-context'
import { formatTimestamp } from '@/lib/dates'

import { type HouseholdDetail, useCreateInvite, useInvites, useRevokeInvite } from '../api'
import { householdErrorMessage } from '../household-errors'
import { buildInviteLink } from '../invite-link'
import { useMemberNames } from '../use-member-names'
import { InviteLinkDialog } from './invite-link-dialog'

interface InvitesSectionProps {
  household: HouseholdDetail
  timeZone: string
}

/** Make an invite link and manage the ones still open. */
export function InvitesSection({ household, timeZone }: InvitesSectionProps) {
  const { common, households } = useMessages()
  const text = households.invites
  const invites = useInvites(household.id)
  const createInvite = useCreateInvite(household.id)
  const revokeInvite = useRevokeInvite(household.id)
  const { nameOf } = useMemberNames(household.members)
  const [link, setLink] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const onCreate = async () => {
    setError(null)
    try {
      const created = await createInvite.mutateAsync()
      setLink(buildInviteLink(window.location.origin, created.token))
    } catch (caught) {
      setError(householdErrorMessage(caught))
    }
  }

  const onRevoke = async (inviteId: string) => {
    setError(null)
    try {
      await revokeInvite.mutateAsync(inviteId)
      toast.success(text.revokedToast)
    } catch (caught) {
      setError(householdErrorMessage(caught))
    }
  }

  const renderOpenInvites = () => {
    if (invites.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.loadFailed} />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void invites.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (invites.isPending) return <Skeleton className="h-10" />
    if (invites.data.length === 0) {
      return <p className="text-sm text-muted-foreground">{text.none}</p>
    }
    return (
      <ul className="flex flex-col divide-y rounded-lg border" aria-label={text.listLabel}>
        {invites.data.map((invite) => {
          const expires = formatTimestamp(invite.expires_at, timeZone)
          return (
            <li key={invite.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <span>{text.row(nameOf(invite.invited_by_member_id), expires)}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={revokeInvite.isPending}
                aria-label={text.revokeLabel(expires)}
                onClick={() => void onRevoke(invite.id)}
              >
                {text.revoke}
              </Button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="invites-title">
      <h2 id="invites-title" className="text-lg font-semibold">
        {text.title}
      </h2>
      <p className="text-sm text-muted-foreground">{text.description}</p>
      <div>
        <Button disabled={createInvite.isPending} onClick={() => void onCreate()}>
          {createInvite.isPending ? text.creating : text.create}
        </Button>
      </div>
      <FormError message={error ?? undefined} />
      <h3 className="text-sm font-medium text-muted-foreground">{text.openTitle}</h3>
      {renderOpenInvites()}
      {link ? (
        <InviteLinkDialog
          link={link}
          onOpenChange={() => {
            setLink(null)
          }}
        />
      ) : null}
    </section>
  )
}
