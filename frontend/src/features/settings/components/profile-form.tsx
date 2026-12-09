import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { ComboboxField } from '@/components/form/combobox-field'
import { FormError } from '@/components/form/form-error'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import type { User } from '@/features/auth/api'
import { applyServerErrors } from '@/features/auth/form-errors'
import { getCurrencyOptions } from '@/lib/currencies'

import { useUpdateProfile } from '../api'
import {
  getChangedFields,
  getTimeZoneOptions,
  PROFILE_FIELDS,
  toProfileFormValues,
} from '../profile-form-helpers'
import { type ProfileFormValues, profileSchema } from '../schemas'

interface ProfileFormProps {
  user: User
}

export function ProfileForm({ user }: ProfileFormProps) {
  const updateProfile = useUpdateProfile()
  const currencyOptions = useMemo(() => getCurrencyOptions(), [])
  const timeZoneOptions = useMemo(() => getTimeZoneOptions(user.timezone), [user.timezone])
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: toProfileFormValues(user),
  })
  const { isSubmitting, isDirty, errors } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    const changes = getChangedFields(values, user)
    if (Object.keys(changes).length === 0) {
      form.reset(toProfileFormValues(user))
      return
    }
    try {
      const updatedUser = await updateProfile.mutateAsync(changes)
      form.reset(toProfileFormValues(updatedUser))
      toast.success('Profile saved.')
    } catch (error) {
      applyServerErrors(form.setError, error, PROFILE_FIELDS)
    }
  })

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)}>
      <FieldGroup>
        <TextField control={form.control} name="name" label="Name" autoComplete="name" />
        <ComboboxField
          control={form.control}
          name="default_currency"
          label="Default currency"
          description="Used for new accounts and totals."
          options={currencyOptions}
          searchPlaceholder="Search currencies…"
          emptyMessage="No currency found."
        />
        <ComboboxField
          control={form.control}
          name="timezone"
          label="Time zone"
          description="Decides when your days and months start."
          options={timeZoneOptions}
          searchPlaceholder="Search time zones…"
          emptyMessage="No time zone found."
        />
        <FormError message={errors.root?.server?.message} />
        <div>
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
