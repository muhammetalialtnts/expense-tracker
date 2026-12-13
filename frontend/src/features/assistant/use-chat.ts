import { useRef, useState } from 'react'

import { useLanguage } from '@/i18n/language-context'

import { useAskAssistant } from './api'
import { type ChatMessage, toRequestHistory } from './chat-history'

export type ChatStatus = 'idle' | 'thinking' | 'failed'

/**
 * The conversation, kept in this component only: closing the page forgets it. A failed question
 * stays in the list so it can be sent again.
 */
export function useChat() {
  const { language } = useLanguage()
  const ask = useAskAssistant()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [status, setStatus] = useState<ChatStatus>('idle')
  const [error, setError] = useState<unknown>(null)
  const nextId = useRef(0)
  // An answer that arrives after "New conversation" belongs to the old conversation.
  const conversation = useRef(0)

  function request(question: string, earlier: readonly ChatMessage[]) {
    const current = conversation.current
    setStatus('thinking')
    setError(null)
    ask.mutate(
      { language, question, history: toRequestHistory(earlier) },
      {
        onSuccess: ({ answer }) => {
          if (current !== conversation.current) return
          setMessages((all) => [...all, { id: nextId.current++, role: 'assistant', text: answer }])
          setStatus('idle')
        },
        onError: (failure) => {
          if (current !== conversation.current) return
          setError(failure)
          setStatus('failed')
        },
      },
    )
  }

  function send(question: string) {
    if (status === 'thinking') return
    const earlier = messages
    setMessages([...earlier, { id: nextId.current++, role: 'user', text: question }])
    request(question, earlier)
  }

  function retry() {
    const last = messages.at(-1)
    if (status !== 'failed' || last?.role !== 'user') return
    request(last.text, messages.slice(0, -1))
  }

  function reset() {
    conversation.current += 1
    setMessages([])
    setStatus('idle')
    setError(null)
  }

  return { messages, status, error, send, retry, reset }
}
