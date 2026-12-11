import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'

import { FormError } from '@/components/form/form-error'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'

import { useLoginMutation } from '../api'
import { applyServerErrors } from '../form-errors'
import { type LoginFormValues, loginSchema } from '../schemas'
import { useMessages } from '@/i18n/language-context'

const LOGIN_FIELDS = ['email', 'password'] as const

/** On success the `me` query holds the user and `GuestOnly` moves on to the intended page. */
export function LoginForm() {
  const login = useLoginMutation()
  const { auth } = useMessages()
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })
  const { isSubmitting, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await login.mutateAsync(values)
    } catch (error) {
      applyServerErrors(form.setError, error, LOGIN_FIELDS)
    }
  })

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)}>
      <FieldGroup>
        <TextField
          control={form.control}
          name="email"
          label={auth.email}
          type="email"
          autoComplete="email"
        />
        <TextField
          control={form.control}
          name="password"
          label={auth.password}
          type="password"
          autoComplete="current-password"
        />
        <FormError message={errors.root?.server?.message} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? auth.login.submitting : auth.login.submit}
        </Button>
      </FieldGroup>
    </form>
  )
}
