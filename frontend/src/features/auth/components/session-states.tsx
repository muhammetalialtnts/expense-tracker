import { LoaderCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useMessages } from '@/i18n/language-context'

export function SessionLoading() {
  const { session } = useMessages().auth
  return (
    <div
      role="status"
      className="flex min-h-svh items-center justify-center gap-2 text-sm text-muted-foreground"
    >
      <LoaderCircle className="size-4 animate-spin" aria-hidden />
      {session.checking}
    </div>
  )
}

interface SessionErrorProps {
  onRetry: () => void
}

export function SessionError({ onRetry }: SessionErrorProps) {
  const { common, auth } = useMessages()
  return (
    <div
      role="alert"
      className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <div>
        <h1 className="text-lg font-semibold">{auth.session.errorTitle}</h1>
        <p className="text-sm text-muted-foreground">{auth.session.errorDescription}</p>
      </div>
      <Button onClick={onRetry}>{common.tryAgain}</Button>
    </div>
  )
}
