import { LoaderCircle } from 'lucide-react'
import { type SyntheticEvent, useId, useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import { useMessages } from '@/i18n/language-context'

import { useSuggestFromText } from '../api'
import { makePrefill, type Prefill } from '../prefill'
import { suggestionErrorText } from '../suggestion-errors'

/** The API's limit. */
const TEXT_MAX_LENGTH = 200

interface QuickEntryProps {
  accounts: readonly Account[]
  categories: readonly Category[]
  today: string
  /** Opens the transaction form with what was understood. Nothing is saved yet. */
  onFilled: (prefill: Prefill) => void
}

/** One sentence, such as "450 market dün", that fills in a new transaction. */
export function QuickEntry({ accounts, categories, today, onFilled }: QuickEntryProps) {
  const messages = useMessages()
  const text = messages.entrySuggestions.quickEntry
  const id = useId()
  const suggest = useSuggestFromText()
  const [sentence, setSentence] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const trimmed = sentence.trim()

  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (trimmed === '' || suggest.isPending) return
    setProblem(null)
    suggest.mutate(trimmed, {
      onSuccess: (suggestion) => {
        const prefill = makePrefill(suggestion, accounts, categories, today, messages)
        if (prefill === null) {
          setProblem(text.nothingRead)
          return
        }
        setSentence('')
        onFilled(prefill)
      },
      onError: (error) => {
        setProblem(suggestionErrorText(error, messages))
      },
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <Label htmlFor={id}>{text.label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          value={sentence}
          maxLength={TEXT_MAX_LENGTH}
          placeholder={text.placeholder}
          autoComplete="off"
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            setSentence(event.target.value)
          }}
        />
        <Button type="submit" variant="outline" disabled={trimmed === '' || suggest.isPending}>
          {suggest.isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
          {suggest.isPending ? text.busy : text.button}
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {text.hint}
      </p>
      {problem === null ? null : <FormError message={problem} />}
    </form>
  )
}
