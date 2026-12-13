import { Link } from 'react-router'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAiStatus } from '@/features/ai/api'
import { useMessages } from '@/i18n/language-context'

import { Chat } from '../components/chat'

export function AssistantPage() {
  const { common, assistant: text } = useMessages()
  const status = useAiStatus()

  const renderContent = () => {
    if (status.isError) {
      return (
        <div className="flex flex-col items-start gap-3">
          <FormError message={text.off.loadFailed} />
          <Button
            variant="outline"
            onClick={() => {
              void status.refetch()
            }}
          >
            {common.tryAgain}
          </Button>
        </div>
      )
    }
    if (status.isPending) return <Skeleton className="h-40" aria-hidden />
    if (!status.data.is_available) {
      return <p className="text-sm text-muted-foreground">{text.off.unavailable}</p>
    }
    if (!status.data.is_enabled) return <TurnedOff />
    return <Chat />
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{text.title}</h1>
        <p className="text-muted-foreground">{text.description}</p>
      </div>
      {renderContent()}
    </div>
  )
}

function TurnedOff() {
  const { off } = useMessages().assistant
  return (
    <div className="flex flex-col items-start gap-3">
      <h2 className="font-medium">{off.title}</h2>
      <p className="text-sm text-muted-foreground">{off.description}</p>
      <Button asChild variant="outline">
        <Link to="/settings">{off.settings}</Link>
      </Button>
    </div>
  )
}
