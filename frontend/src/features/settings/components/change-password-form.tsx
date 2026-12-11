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
import { useMessages } from '@/i18n/language-context'

const PASSWORD_FIELDS = ['current_password', 'new_password'] as const
const EMPTY_VALUES: ChangePasswordFormValues = { current_password: '', new_password: '' }

export function ChangePasswordForm() {
  const changePassword = useChangePassword()
  const { auth, settings } = useMessages()
  const { password } = settings
  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY_VALUES,
  })
  const { isSubmitting, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await changePassword.mutateAsync(values)
      form.reset(EMPTY_VALUES)
      toast.success(password.changed)
    } catch (error) {
      applyServerErrors(form.setError, error, PASSWORD_FIELDS, {
        [AuthErrorCode.invalidPassword]: {
          field: 'current_password',
          message: password.currentIncorrect,
        },
      })
    }
  })

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)}>
      <FieldGroup>
        <TextField
          control={form.control}
          name="current_password"
          label={password.current}
          type="password"
          autoComplete="current-password"
        />
        <TextField
          control={form.control}
          name="new_password"
          label={password.new}
          type="password"
          autoComplete="new-password"
          description={auth.passwordHint(PASSWORD_MIN_LENGTH)}
        />
        <FormError message={errors.root?.server?.message} />
        <div>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? password.submitting : password.submit}
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
