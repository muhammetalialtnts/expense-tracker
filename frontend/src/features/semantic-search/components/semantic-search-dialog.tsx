import { LoaderCircle } from 'lucide-react'
import { type SyntheticEvent, useId, useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { aiErrorText } from '@/features/ai/ai-errors'
import type { Transaction } from '@/features/transactions/api'
import { useMessages } from '@/i18n/language-context'
import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import { type SemanticSearchResult, useReadOlderReceipts, useSemanticSearch } from '../api'

/** The API's limits. */
const QUERY_MIN_LENGTH = 2
const QUERY_MAX_LENGTH = 200

interface SemanticSearchDialogProps {
  onOpenChange: (open: boolean) => void
  onOpenTransaction: (transaction: Transaction) => void
}

/** Finds transactions, receipts and help from a question instead of exact words. */
export function SemanticSearchDialog({
  onOpenChange,
  onOpenTransaction,
}: SemanticSearchDialogProps) {
  const messages = useMessages()
  const text = messages.semanticSearch
  const id = useId()
  const search = useSemanticSearch()
  const [query, setQuery] = useState('')
  const trimmed = query.trim()
  const canSearch = trimmed.length >= QUERY_MIN_LENGTH && !search.isPending

  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (canSearch) search.mutate(trimmed)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          <DialogDescription>{text.description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-2">
          <Label htmlFor={id}>{text.label}</Label>
          <div className="flex gap-2">
            <Input
              id={id}
              value={query}
              maxLength={QUERY_MAX_LENGTH}
              autoComplete="off"
              onChange={(event) => {
                setQuery(event.target.value)
              }}
            />
            <Button type="submit" disabled={!canSearch}>
              {search.isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
              {search.isPending ? text.searching : text.search}
            </Button>
          </div>
        </form>
        {search.isError ? <FormError message={aiErrorText(search.error, messages)} /> : null}
        <div aria-live="polite">
          {search.data ? (
            <Results result={search.data} onOpenTransaction={onOpenTransaction} />
          ) : null}
        </div>
        {search.data && search.data.unread_receipt_count > 0 ? (
          <OlderReceipts unreadCount={search.data.unread_receipt_count} />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function Results({
  result,
  onOpenTransaction,
}: {
  result: SemanticSearchResult
  onOpenTransaction: (transaction: Transaction) => void
}) {
  const text = useMessages().semanticSearch
  const { transactions, help_articles: articles } = result

  return (
    <div className="flex flex-col gap-4">
      {transactions.length === 0 && articles.length === 0 ? (
        <p className="text-sm text-muted-foreground">{text.nothing}</p>
      ) : null}
      {transactions.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">{text.transactions}</h3>
          <ul className="flex flex-col gap-2">
            {transactions.map((transaction) => (
              <li key={transaction.id}>
                <FoundTransaction transaction={transaction} onOpen={onOpenTransaction} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {articles.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">{text.help}</h3>
          {articles.map((article) => (
            <div key={article.title} className="flex flex-col gap-1 rounded-md border p-3 text-sm">
              <p className="font-medium">{article.title}</p>
              <p className="text-muted-foreground">{article.text}</p>
            </div>
          ))}
        </section>
      ) : null}
      {result.is_index_complete ? null : (
        <p className="text-sm text-muted-foreground">{text.incomplete}</p>
      )}
    </div>
  )
}

function FoundTransaction({
  transaction,
  onOpen,
}: {
  transaction: Transaction
  onOpen: (transaction: Transaction) => void
}) {
  const text = useMessages().semanticSearch
  const name = transaction.payee ?? transaction.note ?? text.noPayee
  return (
    <Button
      variant="outline"
      className="h-auto w-full justify-between gap-3 py-2 text-left whitespace-normal"
      aria-label={text.open(
        `${name}, ${formatIsoDate(transaction.occurred_on)}, ${formatMoney(transaction.amount_minor, transaction.currency)}`,
      )}
      onClick={() => {
        onOpen(transaction)
      }}
    >
      <span className="flex min-w-0 flex-col">
        <span className="break-words">{name}</span>
        <span className="text-xs font-normal text-muted-foreground">
          {formatIsoDate(transaction.occurred_on)}
          {transaction.receipt_count > 0
            ? ` · ${text.receipts(String(transaction.receipt_count))}`
            : ''}
        </span>
      </span>
      <span className="tabular-nums">
        {formatMoney(transaction.amount_minor, transaction.currency)}
      </span>
    </Button>
  )
}

function OlderReceipts({ unreadCount }: { unreadCount: number }) {
  const messages = useMessages()
  const text = messages.semanticSearch
  const read = useReadOlderReceipts()
  const left = read.data?.unread_receipt_count ?? unreadCount

  return (
    <div className="flex flex-col items-start gap-2 border-t pt-4 text-sm">
      <div role="status" className="flex flex-col gap-1">
        {read.data ? <p>{text.readDone(String(read.data.read_count))}</p> : null}
        {left > 0 ? <p>{text.unread(String(left))}</p> : null}
      </div>
      {left > 0 ? (
        <>
          <Button
            variant="outline"
            size="sm"
            disabled={read.isPending}
            onClick={() => {
              read.mutate()
            }}
          >
            {read.isPending ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
            {read.isPending ? text.reading : text.read}
          </Button>
          <p className="text-xs text-muted-foreground">{text.readHint}</p>
        </>
      ) : null}
      {read.isError ? <FormError message={aiErrorText(read.error, messages)} /> : null}
    </div>
  )
}
