import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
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
import { TagField } from '@/features/tags/components/tag-field'
import { ReceiptsSection } from '@/features/receipts/components/receipts-section'
import { ApiError } from '@/lib/api-client'

import { type Transaction, useCreateTransaction, useUpdateTransaction } from '../api'
import { TRANSACTION_TYPES } from '../transaction-filters'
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
}

/** Add or edit a transaction. Mount it with a `key` per transaction so each opens fresh. */
export function TransactionFormDialog({
  onOpenChange,
  transaction,
  accounts,
  categories,
  today,
}: TransactionFormDialogProps) {
  const isEditing = transaction !== null
  const { common, transactions: text, receipts: receiptsText } = useMessages()
  const { form: formText } = text
  const createTransaction = useCreateTransaction()
  const updateTransaction = useUpdateTransaction()
  const schema = useMemo(() => makeTransactionSchema(accounts), [accounts])
  const firstActive = accounts.find((account) => !account.is_archived)
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toTransactionFormValues(transaction, {
      type: 'expense',
      accountId: firstActive?.id ?? '',
      today,
    }),
  })
  const { isSubmitting, errors } = form.formState
  const [type, accountId] = useWatch({ control: form.control, name: ['type', 'account_id'] })
  const currency = accounts.find((account) => account.id === accountId)?.currency

  const accountOptions = getAccountOptions(accounts, transaction?.account_id)
  const targetOptions = getTransferTargetOptions(accounts, accountId, transaction?.to_account_id)
  const categoryOptions = type === 'transfer' ? [] : getCategoryOptions(categories, type)

  const changeType = (next: string) => {
    const nextType = TRANSACTION_TYPES.find((candidate) => candidate === next)
    if (!nextType) return
    form.setValue('type', nextType)
    // Expense and income categories differ, and only transfers have a destination.
    form.setValue('category_id', '')
    form.setValue('to_account_id', '')
    form.clearErrors()
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (isEditing) {
        const changes = toTransactionUpdate(values, transaction, accounts)
        if (Object.keys(changes).length > 0) {
          await updateTransaction.mutateAsync({ id: transaction.id, body: changes })
          toast.success(text.savedToast)
        }
      } else {
        await createTransaction.mutateAsync(toTransactionCreate(values, accounts))
        toast.success(text.addedToast(text.types[values.type]))
      }
      onOpenChange(false)
    } catch (error) {
      // The API explains rule violations (e.g. a transfer between currencies) in plain words.
      if (error instanceof ApiError && error.code === INVALID_TRANSACTION) {
        form.setError(SERVER_ERROR_KEY, { message: error.message })
        return
      }
      applyServerErrors(form.setError, error, TRANSACTION_FIELDS)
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
                  {TRANSACTION_TYPES.map((option) => (
                    <TabsTrigger key={option} value={option}>
                      {text.types[option]}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            )}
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
            ) : (
              <SelectField
                control={form.control}
                name="category_id"
                label={formText.category}
                options={categoryOptions}
                placeholder={formText.chooseCategory}
              />
            )}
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
              label={type === 'income' ? formText.from : formText.payee}
              autoComplete="off"
            />
            <TextField
              control={form.control}
              name="note"
              label={formText.note}
              autoComplete="off"
            />
            <TagField control={form.control} name="tag_ids" />
            {isEditing ? (
              <ReceiptsSection transactionId={transaction.id} />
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
              <Button type="submit" disabled={isSubmitting || accountOptions.length === 0}>
                {isSubmitting ? common.saving : isEditing ? common.saveChanges : formText.submit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
