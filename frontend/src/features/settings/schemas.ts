import { z } from 'zod'

import { existingPasswordField, nameField, newPasswordField } from '@/features/auth/schemas'
import { isSupportedCurrency } from '@/lib/currencies'
import { localized } from '@/i18n/current'

export const profileSchema = z.object({
  name: nameField,
  default_currency: z
    .string()
    // Typed `boolean`, not a type guard, so the form value stays a plain string (the saved user's).
    .refine(
      (code): boolean => isSupportedCurrency(code),
      localized((m) => m.common.validation.supportedCurrency),
    ),
  timezone: z.string().min(
    1,
    localized((m) => m.settings.profile.chooseTimeZone),
  ),
})

export const changePasswordSchema = z.object({
  current_password: existingPasswordField,
  new_password: newPasswordField,
})

export const deleteAccountSchema = z.object({
  password: existingPasswordField,
})

export type ProfileFormValues = z.infer<typeof profileSchema>
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>
export type DeleteAccountFormValues = z.infer<typeof deleteAccountSchema>
