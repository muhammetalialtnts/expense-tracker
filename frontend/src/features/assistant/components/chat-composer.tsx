import { SendHorizontal } from 'lucide-react'
import { type KeyboardEvent, type SyntheticEvent, useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useMessages } from '@/i18n/language-context'

import { QUESTION_MAX_LENGTH } from '../chat-history'

interface ChatComposerProps {
  isBusy: boolean
  onSend: (question: string) => void
}

export function ChatComposer({ isBusy, onSend }: ChatComposerProps) {
  const { input } = useMessages().assistant
  const id = useId()
  const [draft, setDraft] = useState('')
  const question = draft.trim()
  const canSend = question !== '' && !isBusy

  function submit() {
    if (!canSend) return
    onSend(question)
    setDraft('')
  }

  function handleSubmit(event: SyntheticEvent) {
    event.preventDefault()
    submit()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Not while an input method is composing, or Enter would send half a word.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    submit()
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <label htmlFor={id} className="sr-only">
        {input.label}
      </label>
      <div className="flex items-end gap-2">
        <Textarea
          id={id}
          value={draft}
          maxLength={QUESTION_MAX_LENGTH}
          placeholder={input.placeholder}
          aria-describedby={`${id}-hint`}
          className="max-h-40 min-h-10 flex-1 resize-none"
          rows={1}
          onChange={(event) => {
            setDraft(event.target.value)
          }}
          onKeyDown={handleKeyDown}
        />
        <Button type="submit" disabled={!canSend}>
          <SendHorizontal aria-hidden />
          {input.send}
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {input.hint}
      </p>
    </form>
  )
}
