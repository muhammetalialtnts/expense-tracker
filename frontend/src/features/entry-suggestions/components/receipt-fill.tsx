import { LoaderCircle, ScanText } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import { checkReceiptFile, RECEIPT_ACCEPT } from '@/features/receipts/receipt-files'
import type { TransactionFormValues } from '@/features/transactions/transaction-form'
import { useMessages } from '@/i18n/language-context'

import { useReadReceipt } from '../api'
import { type FillableField, type FillPlan, planFill } from '../fill-suggestion'
import { suggestionErrorText } from '../suggestion-errors'

interface ReceiptFillProps {
  form: UseFormReturn<TransactionFormValues>
  accounts: readonly Account[]
  categories: readonly Category[]
  isEditing: boolean
  /** The fields the person has touched (from the form's state). */
  dirtyFields: Readonly<Partial<Record<FillableField, boolean | undefined>>>
  /** The receipt that was read. The form attaches it when the transaction is saved. */
  receiptFile: File | null
  onReceiptFileChange: (file: File | null) => void
}

type FileProblem = NonNullable<ReturnType<typeof checkReceiptFile>>

function noticeFor(plan: FillPlan, text: ReturnType<typeof useMessages>['entrySuggestions']) {
  const lines: string[] = []
  lines.push(plan.filled.length > 0 ? text.receipt.checkValues : text.receipt.nothingRead)
  if (plan.currencyMismatch) {
    const { suggestionCurrency, accountCurrency } = plan.currencyMismatch
    lines.push(text.receipt.currencyDiffers(suggestionCurrency, accountCurrency))
  }
  return lines
}

/** Puts the plan into the form. `shouldDirty`: what the AI filled in now counts as typed, so a
 * second reading does not replace it behind the person's back. */
function applyPlan(form: UseFormReturn<TransactionFormValues>, plan: FillPlan): void {
  const { type, account_id, to_account_id, category_id, amount, occurred_on, payee, note } =
    plan.values
  const options = { shouldDirty: true }
  if (type !== undefined) form.setValue('type', type, options)
  if (account_id !== undefined) form.setValue('account_id', account_id, options)
  if (to_account_id !== undefined) form.setValue('to_account_id', to_account_id, options)
  if (category_id !== undefined) form.setValue('category_id', category_id, options)
  if (amount !== undefined) form.setValue('amount', amount, options)
  if (occurred_on !== undefined) form.setValue('occurred_on', occurred_on, options)
  if (payee !== undefined) form.setValue('payee', payee, options)
  if (note !== undefined) form.setValue('note', note, options)
}

/** "Fill in from receipt": the AI reads a picture or PDF and fills in the empty fields. The
 * person checks the values and saves, and saving by hand stays possible while it reads. */
export function ReceiptFill({
  form,
  accounts,
  categories,
  isEditing,
  dirtyFields,
  receiptFile,
  onReceiptFileChange,
}: ReceiptFillProps) {
  const messages = useMessages()
  const text = messages.entrySuggestions
  const read = useReadReceipt()
  const inputRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const [notice, setNotice] = useState<string[]>([])
  // People may type while the receipt is being read: the plan needs what is touched by then.
  const latestDirtyFields = useRef(dirtyFields)
  useEffect(() => {
    latestDirtyFields.current = dirtyFields
  })

  const readFile = async (file: File) => {
    const problem: FileProblem | null = checkReceiptFile(file)
    if (problem) {
      const { problems } = messages.receipts
      const message =
        problem === 'empty'
          ? problems.empty(file.name)
          : problem === 'too-large'
            ? problems.tooLarge(file.name)
            : problems.wrongType(file.name)
      toast.error(message)
      return
    }
    setNotice([])
    try {
      const suggestion = await read.mutateAsync(file)
      const plan = planFill(
        suggestion,
        { values: form.getValues(), dirty: latestDirtyFields.current, isEditing },
        accounts,
        categories,
      )
      applyPlan(form, plan)
      form.clearErrors()
      onReceiptFileChange(file)
      setNotice(noticeFor(plan, text))
    } catch (error) {
      toast.error(suggestionErrorText(error, messages))
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={read.isPending}
          aria-describedby={hintId}
          onClick={() => inputRef.current?.click()}
        >
          {read.isPending ? (
            <LoaderCircle className="animate-spin" aria-hidden />
          ) : (
            <ScanText aria-hidden />
          )}
          {read.isPending ? text.receipt.busy : text.receipt.button}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept={RECEIPT_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={text.receipt.fileInputLabel}
          onChange={(event) => {
            const file = event.target.files?.[0]
            // Choosing the same file again must still fire a change event.
            event.target.value = ''
            if (file) void readFile(file)
          }}
        />
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        {text.receipt.hint}
      </p>
      <div role="status" aria-live="polite" className="flex flex-col gap-1 text-sm">
        {notice.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {receiptFile ? (
          <p className="text-xs text-muted-foreground">
            {text.receipt.willAttach(receiptFile.name)}
          </p>
        ) : null}
      </div>
    </div>
  )
}
