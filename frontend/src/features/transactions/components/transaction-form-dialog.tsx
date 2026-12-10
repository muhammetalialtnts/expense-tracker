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
import { ApiError } from '@/lib/api-client'

import { type Transaction, useCreateTransaction, useUpdateTransaction } from '../api'
import { TYPE_LABELS } from '../transaction-display'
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
          toast.success('Transaction saved.')
        }
      } else {
        await createTransaction.mutateAsync(toTransactionCreate(values, accounts))
        toast.success(`${TYPE_LABELS[values.type]} added.`)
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
              <DialogTitle>
                {isEditing ? `Edit ${TYPE_LABELS[type].toLowerCase()}` : 'New transaction'}
              </DialogTitle>
              <DialogDescription>
                {isEditing
                  ? 'The type can’t be changed; delete it and add a new one instead.'
                  : 'Money spent, received, or moved between your accounts.'}
              </DialogDescription>
            </DialogHeader>
            {isEditing ? null : (
              <Tabs value={type} onValueChange={changeType}>
                <TabsList className="w-full" aria-label="Transaction type">
                  {TRANSACTION_TYPES.map((option) => (
                    <TabsTrigger key={option} value={option}>
                      {TYPE_LABELS[option]}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            )}
            <SelectField
              control={form.control}
              name="account_id"
              label={type === 'transfer' ? 'From account' : 'Account'}
              options={accountOptions}
              placeholder="Choose an account"
            />
            {type === 'transfer' ? (
              <SelectField
                control={form.control}
                name="to_account_id"
                label="To account"
                options={targetOptions}
                placeholder="Choose an account"
                description="Transfers are only possible between accounts in the same currency."
              />
            ) : (
              <SelectField
                control={form.control}
                name="category_id"
                label="Category"
                options={categoryOptions}
                placeholder="Choose a category"
              />
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="amount"
                label={currency ? `Amount (${currency})` : 'Amount'}
                autoComplete="off"
              />
              <DateField control={form.control} name="occurred_on" label="Date" />
            </div>
            <TextField
              control={form.control}
              name="payee"
              label={type === 'income' ? 'From (optional)' : 'Payee (optional)'}
              autoComplete="off"
            />
            <TextField
              control={form.control}
              name="note"
              label="Note (optional)"
              autoComplete="off"
            />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting || accountOptions.length === 0}>
                {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Add transaction'}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
