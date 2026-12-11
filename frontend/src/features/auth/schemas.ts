import { z } from 'zod'

import { localized } from '@/i18n/current'

// Mirrors the backend limits in app/modules/auth/schemas.py and app/models/user.py.
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128
export const NAME_MAX_LENGTH = 100

const emailField = z
  .string()
  .trim()
  .min(
    1,
    localized((m) => m.auth.validation.enterEmail),
  )
  .pipe(z.email(localized((m) => m.auth.validation.validEmail)))

export const nameField = z
  .string()
  .trim()
  .min(
    1,
    localized((m) => m.auth.validation.enterName),
  )
  .max(
    NAME_MAX_LENGTH,
    localized((m) => m.auth.validation.nameTooLong(NAME_MAX_LENGTH)),
  )

/** A password being chosen (register, change password); limits match the backend. */
export const newPasswordField = z
  .string()
  .min(
    PASSWORD_MIN_LENGTH,
    localized((m) => m.auth.validation.passwordTooShort(PASSWORD_MIN_LENGTH)),
  )
  .max(
    PASSWORD_MAX_LENGTH,
    localized((m) => m.auth.validation.passwordTooLong(PASSWORD_MAX_LENGTH)),
  )

/** A password being checked (login, confirming a sensitive change). */
export const existingPasswordField = z
  .string()
  .min(
    1,
    localized((m) => m.auth.validation.enterPassword),
  )
  .max(
    PASSWORD_MAX_LENGTH,
    localized((m) => m.auth.validation.passwordTooLong(PASSWORD_MAX_LENGTH)),
  )

export const loginSchema = z.object({
  email: emailField,
  password: existingPasswordField,
})

export const registerSchema = z.object({
  name: nameField,
  email: emailField,
  password: newPasswordField,
})

export type LoginFormValues = z.infer<typeof loginSchema>
export type RegisterFormValues = z.infer<typeof registerSchema>
