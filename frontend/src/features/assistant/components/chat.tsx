import { MessageSquare, RotateCcw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { useMessages } from '@/i18n/language-context'

import { useChat } from '../use-chat'
import { ChatComposer } from './chat-composer'
import { ChatMessageList } from './chat-message-list'

export function Chat() {
  const text = useMessages().assistant
  const { messages, status, error, send, retry, reset } = useChat()

  return (
    <div className="flex flex-col gap-4">
      {messages.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageSquare aria-hidden />
            </EmptyMedia>
            <EmptyTitle>{text.empty.title}</EmptyTitle>
            <EmptyDescription>{text.empty.description}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <ul className="flex flex-wrap justify-center gap-2" aria-label={text.empty.title}>
              {text.empty.examples.map((example) => (
                <li key={example}>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-auto py-1.5 whitespace-normal"
                    onClick={() => {
                      send(example)
                    }}
                  >
                    {example}
                  </Button>
                </li>
              ))}
            </ul>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <ChatMessageList messages={messages} status={status} error={error} onRetry={retry} />
          <div>
            <Button variant="ghost" size="sm" onClick={reset}>
              <RotateCcw aria-hidden />
              {text.newConversation}
            </Button>
          </div>
        </>
      )}
      <ChatComposer isBusy={status === 'thinking'} onSend={send} />
      <p className="text-xs text-muted-foreground">{text.mistakes}</p>
    </div>
  )
}
