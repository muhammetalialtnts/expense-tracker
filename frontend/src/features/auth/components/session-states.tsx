import { LoaderCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'

export function SessionLoading() {
  return (
    <div
      role="status"
      className="flex min-h-svh items-center justify-center gap-2 text-sm text-muted-foreground"
    >
      <LoaderCircle className="size-4 animate-spin" aria-hidden />
      Checking your session…
    </div>
  )
}

interface SessionErrorProps {
  onRetry: () => void
}

export function SessionError({ onRetry }: SessionErrorProps) {
  return (
    <div
      role="alert"
      className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <div>
        <h1 className="text-lg font-semibold">Could not check your session</h1>
        <p className="text-sm text-muted-foreground">
          The server did not respond. Check your connection and try again.
        </p>
      </div>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  )
}
