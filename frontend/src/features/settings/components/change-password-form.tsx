import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { applyServerErrors, AuthErrorCode } from '@/features/auth/form-errors'
import { PASSWORD_MIN_LENGTH } from '@/features/auth/schemas'

import { useChangePassword } from '../api'
import { type ChangePasswordFormValues, changePasswordSchema } from '../schemas'

const PASSWORD_FIELDS = ['current_password', 'new_password'] as const
const EMPTY_VALUES: ChangePasswordFormValues = { current_password: '', new_password: '' }
const WRONG_CURRENT_PASSWORD = {
  [AuthErrorCode.invalidPassword]: {
    field: 'current_password',
    message: 'Current password is incorrect.',
  },
} as const

export function ChangePasswordForm() {
  const changePassword = useChangePassword()
  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY_VALUES,
  })
  const { isSubmitting, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await changePassword.mutateAsync(values)
      form.reset(EMPTY_VALUES)
      toast.success('Password changed. Your other devices were signed out.')
    } catch (error) {
      applyServerErrors(form.setError, error, PASSWORD_FIELDS, WRONG_CURRENT_PASSWORD)
    }
  })

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)}>
      <FieldGroup>
        <TextField
          control={form.control}
          name="current_password"
          label="Current password"
          type="password"
          autoComplete="current-password"
        />
        <TextField
          control={form.control}
          name="new_password"
          label="New password"
          type="password"
          autoComplete="new-password"
          description={`At least ${String(PASSWORD_MIN_LENGTH)} characters.`}
        />
        <FormError message={errors.root?.server?.message} />
        <div>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Changing…' : 'Change password'}
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
