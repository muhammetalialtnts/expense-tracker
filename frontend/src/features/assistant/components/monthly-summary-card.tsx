import { Loader2 } from 'lucide-react'
import { useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { aiErrorText } from '@/features/ai/ai-errors'
import { MonthSwitcher } from '@/features/budgets/components/month-switcher'
import { useLanguage, useMessages } from '@/i18n/language-context'
import { ApiError } from '@/lib/api-client'
import { formatTimestamp } from '@/lib/dates'

import { useMonthlySummary, useWriteMonthlySummary } from '../summary-api'

const NOTHING_TO_SUMMARIZE = 'NOTHING_TO_SUMMARIZE'

interface MonthlySummaryCardProps {
  /** `YYYY-MM` in the user's time zone. */
  currentMonth: string
  timezone: string
}

/** A few sentences about a month, written only when the user asks for them. */
export function MonthlySummaryCard({ currentMonth, timezone }: MonthlySummaryCardProps) {
  const { language } = useLanguage()
  const text = useMessages().assistant.summary
  const [month, setMonth] = useState(currentMonth)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <MonthSwitcher
          month={month}
          currentMonth={currentMonth}
          lastMonth={currentMonth}
          onChange={setMonth}
        />
        {/* Keyed, so an error or a running request never shows under another month. */}
        <SummaryOfMonth key={`${month}-${language}`} month={month} timezone={timezone} />
      </CardContent>
    </Card>
  )
}

function SummaryOfMonth({ month, timezone }: { month: string; timezone: string }) {
  const { language } = useLanguage()
  const messages = useMessages()
  const text = messages.assistant.summary
  const summary = useMonthlySummary({ month, language })
  const write = useWriteMonthlySummary()

  if (summary.isPending) return <Skeleton className="h-16" aria-hidden />
  if (summary.isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <FormError message={text.loadFailed} />
        <Button
          variant="outline"
          onClick={() => {
            void summary.refetch()
          }}
        >
          {messages.common.tryAgain}
        </Button>
      </div>
    )
  }

  const isEmptyMonth = write.error instanceof ApiError && write.error.code === NOTHING_TO_SUMMARIZE
  const errorText = isEmptyMonth ? text.nothing : aiErrorText(write.error, messages)
  const buttonLabel = summary.data ? text.writeAgain : text.write
  return (
    <div className="flex flex-col items-start gap-3">
      <div aria-live="polite" className="flex flex-col gap-1">
        {summary.data ? (
          <>
            <p className="break-words whitespace-pre-wrap">{summary.data.text}</p>
            <p className="text-xs text-muted-foreground">
              {text.writtenAt(formatTimestamp(summary.data.created_at, timezone))} {text.mistakes}
            </p>
          </>
        ) : null}
      </div>
      {write.isError ? <FormError message={errorText} /> : null}
      <Button
        variant="outline"
        disabled={write.isPending}
        onClick={() => {
          write.mutate({ month, language })
        }}
      >
        {write.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {write.isPending ? text.writing : buttonLabel}
      </Button>
    </div>
  )
}
