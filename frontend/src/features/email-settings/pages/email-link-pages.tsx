import type { UseMutationResult } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { AuthCard } from '@/features/auth/components/auth-card'
import { useMessages } from '@/i18n/language-context'

import { useConfirmEmail, useUnsubscribe } from '../api'
import { emailErrorText } from '../email-errors'
import { readEmailToken } from '../email-link'

interface EmailLinkPageProps {
  text: { title: string; description: string; action: string; done: string }
  action: UseMutationResult<unknown, Error, string>
}

/**
 * Where a link in an email lands, signed in or not. It waits for a click: mail programs open links
 * by themselves to check them, and that must not count as an answer.
 */
function EmailLinkPage({ text, action }: EmailLinkPageProps) {
  const messages = useMessages()
  const { emailSettings } = messages
  const token = readEmailToken(useLocation().hash)
  const problem =
    token === null
      ? emailSettings.errors.badLink
      : action.isError
        ? emailErrorText(action.error, messages)
        : undefined

  return (
    <AuthCard
      title={text.title}
      description={text.description}
      footer={
        <Link to="/" className="font-medium text-foreground underline underline-offset-4">
          {emailSettings.openApp}
        </Link>
      }
    >
      {action.isSuccess ? (
        <p role="status">{text.done}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <FormError message={problem} />
          {token === null ? null : (
            <Button
              disabled={action.isPending}
              onClick={() => {
                action.mutate(token)
              }}
            >
              {text.action}
            </Button>
          )}
        </div>
      )}
    </AuthCard>
  )
}

export function ConfirmEmailPage() {
  return <EmailLinkPage text={useMessages().emailSettings.confirm} action={useConfirmEmail()} />
}

export function UnsubscribePage() {
  return <EmailLinkPage text={useMessages().emailSettings.unsubscribe} action={useUnsubscribe()} />
}
