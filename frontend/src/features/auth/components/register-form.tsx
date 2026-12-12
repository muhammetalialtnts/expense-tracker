import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'

import { useRegisterMutation } from '../api'
import { applyServerErrors } from '../form-errors'
import { PASSWORD_MIN_LENGTH, type RegisterFormValues, registerSchema } from '../schemas'
import { useLanguage } from '@/i18n/language-context'

const REGISTER_FIELDS = ['name', 'email', 'password'] as const

/** Registering also signs the user in; `GuestOnly` then moves on to the intended page. */
export function RegisterForm() {
  const register = useRegisterMutation()
  const {
    language,
    messages: { auth },
  } = useLanguage()
  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  })
  const { isSubmitting, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const user = await register.mutateAsync({ ...values, language })
      toast.success(auth.register.welcome(user.name))
    } catch (error) {
      applyServerErrors(form.setError, error, REGISTER_FIELDS)
    }
  })

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)}>
      <FieldGroup>
        <TextField control={form.control} name="name" label={auth.name} autoComplete="name" />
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
          autoComplete="new-password"
          description={auth.passwordHint(PASSWORD_MIN_LENGTH)}
        />
        <FormError message={errors.root?.server?.message} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? auth.register.submitting : auth.register.submit}
        </Button>
      </FieldGroup>
    </form>
  )
}
