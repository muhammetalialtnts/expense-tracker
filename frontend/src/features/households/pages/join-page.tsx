import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useMessages } from '@/i18n/language-context'
import { ApiError } from '@/lib/api-client'

import { useAcceptInvite, useInvitePreview } from '../api'
import { householdErrorMessage } from '../household-errors'
import { HOUSEHOLDS_PATH, readInviteToken } from '../invite-link'

/** Which message a failed preview or join deserves; `null` shows the server's known sentence. */
function joinProblem(error: unknown, text: ReturnType<typeof useMessages>['households']['join']) {
  if (!(error instanceof ApiError)) return householdErrorMessage(error)
  switch (error.code) {
    case 'INVITE_NOT_FOUND':
      return text.invalid
    case 'ALREADY_MEMBER':
      return text.alreadyMember
    case 'HOUSEHOLD_FULL':
      return text.full
    case 'TOO_MANY_HOUSEHOLDS':
      return text.tooMany
    case 'RATE_LIMITED':
      return text.rateLimited
    default:
      return householdErrorMessage(error)
  }
}

/**
 * Where an invite link lands. The token is in the URL fragment, so it is read from there and
 * never sent anywhere but the two API calls. It survives signing in or registering because the
 * sign-in guard keeps the whole path, fragment included.
 */
export function JoinPage() {
  const { common, households } = useMessages()
  const text = households.join
  const token = readInviteToken(useLocation().hash)
  const preview = useInvitePreview(token)
  const accept = useAcceptInvite()
  const navigate = useNavigate()
  const [joinError, setJoinError] = useState<unknown>(null)

  const onJoin = async () => {
    if (token === null) return
    setJoinError(null)
    try {
      const joined = await accept.mutateAsync(token)
      toast.success(text.joinedToast)
      await navigate(`${HOUSEHOLDS_PATH}/${joined.id}`, { replace: true })
    } catch (error) {
      setJoinError(error)
    }
  }

  const renderBody = () => {
    if (token === null) return <FormError message={text.missing} />
    if (preview.isPending) {
      return <Skeleton className="h-24" aria-busy="true" aria-label={text.checking} />
    }
    if (preview.isError) {
      // A bad link will not get better by asking again; only a lost connection might.
      const canRetry = !(preview.error instanceof ApiError && preview.error.isClientError)
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={joinProblem(preview.error, text)} />
          {canRetry ? (
            <Button
              variant="outline"
              onClick={() => {
                void preview.refetch()
              }}
            >
              {common.tryAgain}
            </Button>
          ) : null}
        </div>
      )
    }
    const isMember = joinError instanceof ApiError && joinError.code === 'ALREADY_MEMBER'
    return (
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {text.invitedBy(preview.data.invited_by_name)}
          </p>
          <p className="text-xl font-semibold">{preview.data.household_name}</p>
        </div>
        <p className="text-sm text-muted-foreground">{text.privacy}</p>
        {joinError ? <FormError message={joinProblem(joinError, text)} /> : null}
        <div className="flex flex-wrap gap-2">
          {isMember ? (
            <Button asChild>
              <Link to={HOUSEHOLDS_PATH}>{text.openHousehold}</Link>
            </Button>
          ) : (
            <Button disabled={accept.isPending} onClick={() => void onJoin()}>
              {accept.isPending ? text.joining : text.join}
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to={HOUSEHOLDS_PATH}>{text.notNow}</Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>{text.title}</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>{renderBody()}</CardContent>
      </Card>
    </div>
  )
}
