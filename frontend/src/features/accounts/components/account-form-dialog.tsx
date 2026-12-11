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
import { accountTypeOptions } from '../account-types'
import { type Account, useCreateAccount, useUpdateAccount } from '../api'
import { useMessages } from '@/i18n/language-context'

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
  const { common, accounts } = useMessages()
  const { form: text } = accounts
  const nameTaken: CodeFieldErrors<(typeof ACCOUNT_FIELDS)[number]> = {
    ACCOUNT_NAME_TAKEN: { field: 'name', message: text.nameTaken },
  }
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
          toast.success(common.savedToast(values.name))
        }
      } else {
        await createAccount.mutateAsync(toAccountCreate(values))
        toast.success(common.addedToast(values.name))
      }
      close()
    } catch (error) {
      applyServerErrors(form.setError, error, ACCOUNT_FIELDS, nameTaken)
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
              <DialogTitle>{isEditing ? text.editTitle : text.newTitle}</DialogTitle>
              <DialogDescription>
                {isEditing ? text.editDescription(account.currency) : text.newDescription}
              </DialogDescription>
            </DialogHeader>
            <TextField control={form.control} name="name" label={common.name} autoComplete="off" />
            <SelectField
              control={form.control}
              name="type"
              label={common.type}
              options={accountTypeOptions(accounts.types)}
            />
            {isEditing ? null : (
              <ComboboxField
                control={form.control}
                name="currency"
                label={common.currency}
                options={currencyOptions}
                searchPlaceholder={common.searchCurrencies}
                emptyMessage={common.noCurrency}
                description={text.currencyHint}
              />
            )}
            <TextField
              control={form.control}
              name="opening_balance"
              label={text.openingBalance}
              autoComplete="off"
              description={text.openingBalanceHint}
            />
            <FormError message={errors.root?.server?.message} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  {common.cancel}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? common.saving : isEditing ? common.saveChanges : text.submit}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
