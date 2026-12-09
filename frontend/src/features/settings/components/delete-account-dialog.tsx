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

const DELETE_FIELDS = ['password'] as const
const EMPTY_VALUES: DeleteAccountFormValues = { password: '' }
const WRONG_PASSWORD = {
  [AuthErrorCode.invalidPassword]: { field: 'password', message: 'Password is incorrect.' },
} as const

/** Asks for the password before permanently deleting the account, then signs out to /login. */
export function DeleteAccountDialog() {
  const [isOpen, setIsOpen] = useState(false)
  const deleteAccount = useDeleteAccount()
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
      applyServerErrors(form.setError, error, DELETE_FIELDS, WRONG_PASSWORD)
      return
    }
    toast.success('Your account has been deleted.')
    await navigate(LOGIN_PATH, { replace: true })
  })

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">Delete account</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form noValidate onSubmit={(event) => void onSubmit(event)}>
          <FieldGroup>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes your account and all of its data. It cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <TextField
              control={form.control}
              name="password"
              label="Password"
              type="password"
              autoComplete="current-password"
              description="Enter your password to confirm."
            />
            <FormError message={errors.root?.server?.message} />
            <AlertDialogFooter>
              <AlertDialogCancel type="button" disabled={isSubmitting}>
                Cancel
              </AlertDialogCancel>
              <Button type="submit" variant="destructive" disabled={isSubmitting}>
                {isSubmitting ? 'Deleting…' : 'Delete account'}
              </Button>
            </AlertDialogFooter>
          </FieldGroup>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
