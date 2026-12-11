import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import { TextField } from '@/components/form/text-field'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { applyServerErrors, AuthErrorCode } from '@/features/auth/form-errors'
import { LOGIN_PATH } from '@/features/auth/return-path'

import { useDeleteAccount } from '../api'
import { type DeleteAccountFormValues, deleteAccountSchema } from '../schemas'
import { useMessages } from '@/i18n/language-context'

const DELETE_FIELDS = ['password'] as const
const EMPTY_VALUES: DeleteAccountFormValues = { password: '' }

/** Asks for the password before permanently deleting the account, then signs out to /login. */
export function DeleteAccountDialog() {
  const [isOpen, setIsOpen] = useState(false)
  const deleteAccount = useDeleteAccount()
  const { common, auth, settings } = useMessages()
  const { deleteAccount: messages } = settings
  const navigate = useNavigate()
  const form = useForm<DeleteAccountFormValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: EMPTY_VALUES,
  })
  const { isSubmitting, errors } = form.formState

  const onOpenChange = (open: boolean) => {
    // Keep the dialog up while the request runs so the outcome is never hidden.
    if (isSubmitting) return
    setIsOpen(open)
    if (!open) form.reset(EMPTY_VALUES)
  }

  // mutateAsync rather than mutate callbacks: the guard unmounts this page as soon as `me` is null.
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await deleteAccount.mutateAsync(values)
    } catch (error) {
      applyServerErrors(form.setError, error, DELETE_FIELDS, {
        [AuthErrorCode.invalidPassword]: { field: 'password', message: messages.passwordIncorrect },
      })
      return
    }
    toast.success(messages.deleted)
    await navigate(LOGIN_PATH, { replace: true })
  })

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">{messages.submit}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form noValidate onSubmit={(event) => void onSubmit(event)}>
          <FieldGroup>
            <AlertDialogHeader>
              <AlertDialogTitle>{messages.confirmTitle}</AlertDialogTitle>
              <AlertDialogDescription>{messages.confirmDescription}</AlertDialogDescription>
            </AlertDialogHeader>
            <TextField
              control={form.control}
              name="password"
              label={auth.password}
              type="password"
              autoComplete="current-password"
              description={messages.passwordHint}
            />
            <FormError message={errors.root?.server?.message} />
            <AlertDialogFooter>
              <AlertDialogCancel type="button" disabled={isSubmitting}>
                {common.cancel}
              </AlertDialogCancel>
              <Button type="submit" variant="destructive" disabled={isSubmitting}>
                {isSubmitting ? common.deleting : messages.submit}
              </Button>
            </AlertDialogFooter>
          </FieldGroup>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
