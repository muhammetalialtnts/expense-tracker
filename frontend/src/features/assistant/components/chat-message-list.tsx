import { Loader2 } from 'lucide-react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { aiErrorText } from '@/features/ai/ai-errors'
import { useMessages } from '@/i18n/language-context'
import { cn } from '@/lib/utils'

import type { ChatMessage } from '../chat-history'
import type { ChatStatus } from '../use-chat'

interface ChatMessageListProps {
  messages: readonly ChatMessage[]
  status: ChatStatus
  error: unknown
  onRetry: () => void
}

/**
 * A live region, so screen readers announce each new answer. Answers are plain text: line breaks
 * are kept, nothing is interpreted as HTML or Markdown.
 */
export function ChatMessageList({ messages, status, error, onRetry }: ChatMessageListProps) {
  const all = useMessages()
  const text = all.assistant

  return (
    <div
      role="log"
      aria-live="polite"
      aria-label={text.conversationLabel}
      className="flex flex-col gap-3"
    >
      {messages.map((message) => (
        <div
          key={message.id}
          className={cn(
            'flex max-w-[85%] flex-col gap-1 rounded-lg border px-3 py-2 text-sm',
            message.role === 'user' ? 'self-end bg-muted' : 'self-start bg-card',
          )}
        >
          <span className="text-xs font-medium text-muted-foreground">
            {text.roles[message.role]}
          </span>
          <p className="break-words whitespace-pre-wrap">{message.text}</p>
        </div>
      ))}
      {status === 'thinking' ? (
        <p
          role="status"
          className="flex items-center gap-2 self-start text-sm text-muted-foreground"
        >
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {text.thinking}
        </p>
      ) : null}
      {status === 'failed' ? (
        <div className="flex flex-col items-start gap-2">
          <FormError message={aiErrorText(error, all)} />
          <Button variant="outline" size="sm" onClick={onRetry}>
            {text.retry}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
