import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { ComboboxField } from '@/components/form/combobox-field'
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
import { applyServerErrors, type CodeFieldErrors } from '@/features/auth/form-errors'
import { getCurrencyOptions } from '@/lib/currencies'

import {
  ACCOUNT_FIELDS,
  type AccountFormValues,
  accountFormSchema,
  toAccountCreate,
  toAccountFormValues,
  toAccountUpdate,
} from '../account-form'
import { ACCOUNT_TYPE_OPTIONS } from '../account-types'
import { type Account, useCreateAccount, useUpdateAccount } from '../api'

const NAME_TAKEN: CodeFieldErrors<(typeof ACCOUNT_FIELDS)[number]> = {
  ACCOUNT_NAME_TAKEN: { field: 'name', message: 'You already have an account with this name.' },
}

interface AccountFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The account to edit, or `null` to create one. */
  account: Account | null
  defaultCurrency: string
}

/** Create or edit an account. Mount it with a `key` per account so each opens with fresh values. */
export function AccountFormDialog({
  open,
  onOpenChange,
  account,
  defaultCurrency,
}: AccountFormDialogProps) {
  const isEditing = account !== null
  const createAccount = useCreateAccount()
  const updateAccount = useUpdateAccount()
  const currencyOptions = useMemo(() => getCurrencyOptions(), [])
  const form = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: toAccountFormValues(account, defaultCurrency),
  })
  const { isSubmitting, errors } = form.formState

  const close = () => {
    onOpenChange(false)
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (isEditing) {
        const changes = toAccountUpdate(values, account)
        if (Object.keys(changes).length > 0) {
          await updateAccount.mutateAsync({ id: account.id, body: changes })
          toast.success(`${values.name} saved.`)
        }
      } else {
        await createAccount.mutateAsync(toAccountCreate(values))
        toast.success(`${values.name} added.`)
      }
      close()
    } catch (error) {
      applyServerErrors(form.setError, error, ACCOUNT_FIELDS, NAME_TAKEN)
    }
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Keep the dialog up while saving so the outcome is never hidden.
        if (!isSubmitting) onOpenChange(next)
      }}
    >
      <DialogContent>
        <form noValidate onSubmit={(event) => void onSubmit(event)}>
          <FieldGroup>
            <DialogHeader>
              <DialogTitle>{isEditing ? 'Edit account' : 'New account'}</DialogTitle>
              <DialogDescription>
                {isEditing
                  ? `Amounts in this account are in ${account.currency}.`
                  : 'Cash, a bank account, a card or savings.'}
              </DialogDescription>
            </DialogHeader>
            <TextField control={form.control} name="name" label="Name" autoComplete="off" />
            <SelectField
              control={form.control}
              name="type"
              label="Type"
              options={ACCOUNT_TYPE_OPTIONS}
            />
            {isEditing ? null : (
              <ComboboxField
                control={form.control}
                name="currency"
                label="Currency"
                options={currencyOptions}
                searchPlaceholder="Search currencies…"
                emptyMessage="No currency found."
                description="Can't be changed later."
              />
            )}
            <TextField
              control={form.control}
              name="opening_balance"
              label="Opening balance"
              autoComplete="off"
              description="What the account held before you started tracking it. Negative for debt."
            />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Add account'}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
