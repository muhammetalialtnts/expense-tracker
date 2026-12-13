import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'

import { DateField } from '@/components/form/date-field'
import { FormError } from '@/components/form/form-error'
import { SelectField } from '@/components/form/select-field'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Account } from '@/features/accounts/api'
import { applyServerErrors, SERVER_ERROR_KEY } from '@/features/auth/form-errors'
import type { Category } from '@/features/categories/api'
import { useIsAiOn } from '@/features/ai/api'
import type { Prefill } from '@/features/entry-suggestions/prefill'
import { ReceiptFill } from '@/features/entry-suggestions/components/receipt-fill'
import { receiptErrorMessage } from '@/features/receipts/receipt-errors'
import { TagField } from '@/features/tags/components/tag-field'
import { useUploadReceipt } from '@/features/receipts/api'
import { ReceiptsSection } from '@/features/receipts/components/receipts-section'
import { splitFailureMessage } from '@/features/households/split/save-failure'
import { SplitSection } from '@/features/households/split/split-section'
import { useSplitEditor } from '@/features/households/split/use-split-editor'
import { useSplitSave } from '@/features/households/split/use-split-save'
import { ApiError } from '@/lib/api-client'
import { parseAmountInput } from '@/lib/money'

import type { Transaction } from '../api'
import { NEW_TRANSACTION_TYPES } from '../transaction-filters'
import {
  getAccountOptions,
  getCategoryOptions,
  getTransferTargetOptions,
  makeTransactionSchema,
  TRANSACTION_FIELDS,
  type TransactionFormValues,
  toTransactionCreate,
  toTransactionFormValues,
  toTransactionUpdate,
} from '../transaction-form'
import { useMessages } from '@/i18n/language-context'

const INVALID_TRANSACTION = 'INVALID_TRANSACTION'

interface TransactionFormDialogProps {
  onOpenChange: (open: boolean) => void
  /** The transaction to edit, or `null` to add one. */
  transaction: Transaction | null
  accounts: readonly Account[]
  categories: readonly Category[]
  /** Today in the user's time zone: the date a new transaction starts with. */
  today: string
  /** What the AI suggested for a new transaction. */
  prefill?: Prefill | null
}

/** Add or edit a transaction. Mount it with a `key` per transaction so each opens fresh. */
export function TransactionFormDialog({
  onOpenChange,
  transaction,
  accounts,
  categories,
  today,
  prefill = null,
}: TransactionFormDialogProps) {
  // Once a new transaction exists, even if its split failed, saving again must edit it.
  const [savedTransaction, setSavedTransaction] = useState<Transaction | null>(null)
  // A receipt the AI read: it is attached to the transaction once that is saved.
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const isAiOn = useIsAiOn()
  const current = savedTransaction ?? transaction
  const isEditing = current !== null
  const { common, transactions: text, receipts: receiptsText } = useMessages()
  const { form: formText } = text
  const saveWithSplit = useSplitSave()
  // Bound to the edited transaction only for refreshing its list; a new one has no list yet.
  const uploadReceipt = useUploadReceipt(current?.id ?? '')
  const schema = useMemo(() => makeTransactionSchema(accounts), [accounts])
  const firstActive = accounts.find((account) => !account.is_archived)
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      ...toTransactionFormValues(transaction, {
        type: 'expense',
        accountId: firstActive?.id ?? '',
        today,
      }),
      ...prefill?.values,
    },
  })
  const { isSubmitting, errors, dirtyFields } = form.formState
  // Reading a receipt must not replace them either.
  const prefilledFields = Object.fromEntries((prefill?.filled ?? []).map((field) => [field, true]))
  const [type, accountId, amountText, categoryId] = useWatch({
    control: form.control,
    name: ['type', 'account_id', 'amount', 'category_id'],
  })
  const currency = accounts.find((account) => account.id === accountId)?.currency
  const amountMinor = currency ? parseAmountInput(amountText, currency) : null
  const splitEditor = useSplitEditor({
    transactionId: current?.id ?? null,
    type,
    amountMinor: amountMinor !== null && amountMinor > 0 ? amountMinor : null,
    currency: currency ?? '',
    // The category's name only: the payee and note are private to the payer.
    categoryName: categories.find((category) => category.id === categoryId)?.name ?? '',
  })

  const accountOptions = getAccountOptions(accounts, current?.account_id)
  const targetOptions = getTransferTargetOptions(accounts, accountId, current?.to_account_id)
  const hasCategory = type === 'expense' || type === 'income'
  const categoryOptions = hasCategory ? getCategoryOptions(categories, type) : []

  const changeType = (next: string) => {
    const nextType = NEW_TRANSACTION_TYPES.find((candidate) => candidate === next)
    if (!nextType) return
    form.setValue('type', nextType)
    // Expense and income categories differ, and only transfers have a destination.
    form.setValue('category_id', '')
    form.setValue('to_account_id', '')
    form.clearErrors()
  }

  const onSubmit = form.handleSubmit(async (values) => {
    if (splitEditor.hasProblems) {
      splitEditor.markTriedToSave()
      return
    }
    const outcome = await saveWithSplit({
      transaction: current,
      createBody: toTransactionCreate(values, accounts),
      changes: current ? toTransactionUpdate(values, current, accounts) : {},
      existingSplit: splitEditor.existingSplit,
      intent: splitEditor.intent,
    })
    if (outcome.ok) {
      toast.success(isEditing ? text.savedToast : text.addedToast(text.types[values.type]))
      if (receiptFile) {
        try {
          await uploadReceipt.mutateAsync({
            transactionId: outcome.transaction.id,
            file: receiptFile,
          })
        } catch (error) {
          toast.error(receiptsText.problems.failed(receiptFile.name, receiptErrorMessage(error)))
        }
      }
      onOpenChange(false)
      return
    }
    if (outcome.transaction) setSavedTransaction(outcome.transaction)
    const message = splitFailureMessage(outcome)
    if (message) {
      form.setError(SERVER_ERROR_KEY, { message })
    } else if (outcome.error instanceof ApiError && outcome.error.code === INVALID_TRANSACTION) {
      // The API explains rule violations (e.g. a transfer between currencies) in plain words.
      form.setError(SERVER_ERROR_KEY, { message: outcome.error.message })
    } else {
      applyServerErrors(form.setError, outcome.error, TRANSACTION_FIELDS)
    }
  })

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        // Keep the dialog up while saving so the outcome is never hidden.
        if (!isSubmitting) onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <form noValidate onSubmit={(event) => void onSubmit(event)}>
          <FieldGroup>
            <DialogHeader>
              <DialogTitle>{isEditing ? formText.editTitle[type] : formText.newTitle}</DialogTitle>
              <DialogDescription>
                {isEditing ? formText.editDescription : formText.newDescription}
              </DialogDescription>
            </DialogHeader>
            {isEditing ? null : (
              <Tabs value={type} onValueChange={changeType}>
                <TabsList className="w-full" aria-label={formText.typeLabel}>
                  {NEW_TRANSACTION_TYPES.map((option) => (
                    <TabsTrigger
                      key={option}
                      value={option}
                      // There are no tab panels: the tabs only change the form below.
                      aria-controls={undefined}
                    >
                      {text.types[option]}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            )}
            {prefill ? (
              <div className="flex flex-col gap-1 text-sm">
                {prefill.notice.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            ) : null}
            {isAiOn && hasCategory ? (
              <ReceiptFill
                form={form}
                accounts={accounts}
                categories={categories}
                isEditing={isEditing}
                dirtyFields={{ ...prefilledFields, ...dirtyFields }}
                receiptFile={receiptFile}
                onReceiptFileChange={setReceiptFile}
              />
            ) : null}
            <SelectField
              control={form.control}
              name="account_id"
              label={type === 'transfer' ? formText.fromAccount : formText.account}
              options={accountOptions}
              placeholder={formText.chooseAccount}
            />
            {type === 'transfer' ? (
              <SelectField
                control={form.control}
                name="to_account_id"
                label={formText.toAccount}
                options={targetOptions}
                placeholder={formText.chooseAccount}
                description={formText.transferHint}
              />
            ) : null}
            {hasCategory ? (
              <SelectField
                control={form.control}
                name="category_id"
                label={formText.category}
                options={categoryOptions}
                placeholder={formText.chooseCategory}
              />
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="amount"
                label={currency ? formText.amountIn(currency) : formText.amount}
                autoComplete="off"
              />
              <DateField control={form.control} name="occurred_on" label={formText.date} />
            </div>
            <TextField
              control={form.control}
              name="payee"
              label={type === 'income' || type === 'repayment' ? formText.from : formText.payee}
              autoComplete="off"
            />
            <TextField
              control={form.control}
              name="note"
              label={formText.note}
              autoComplete="off"
            />
            <TagField control={form.control} name="tag_ids" />
            <SplitSection editor={splitEditor} currency={currency ?? ''} />
            {isEditing ? (
              <ReceiptsSection transactionId={current.id} />
            ) : (
              <p className="text-xs text-muted-foreground">{receiptsText.afterSaving}</p>
            )}
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={isSubmitting || splitEditor.isBusy || accountOptions.length === 0}
              >
                {isSubmitting ? common.saving : isEditing ? common.saveChanges : formText.submit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
