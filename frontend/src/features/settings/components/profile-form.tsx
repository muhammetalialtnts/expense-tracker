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
import { useMessages } from '@/i18n/language-context'

interface ProfileFormProps {
  user: User
}

export function ProfileForm({ user }: ProfileFormProps) {
  const updateProfile = useUpdateProfile()
  const { common, auth, settings } = useMessages()
  const { profile } = settings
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
      toast.success(profile.saved)
    } catch (error) {
      applyServerErrors(form.setError, error, PROFILE_FIELDS)
    }
  })

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)}>
      <FieldGroup>
        <TextField control={form.control} name="name" label={auth.name} autoComplete="name" />
        <ComboboxField
          control={form.control}
          name="default_currency"
          label={profile.defaultCurrency}
          description={profile.defaultCurrencyHint}
          options={currencyOptions}
          searchPlaceholder={profile.searchCurrencies}
          emptyMessage={profile.noCurrency}
        />
        <ComboboxField
          control={form.control}
          name="timezone"
          label={profile.timeZone}
          description={profile.timeZoneHint}
          options={timeZoneOptions}
          searchPlaceholder={profile.searchTimeZones}
          emptyMessage={profile.noTimeZone}
        />
        <FormError message={errors.root?.server?.message} />
        <div>
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? common.saving : common.saveChanges}
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
