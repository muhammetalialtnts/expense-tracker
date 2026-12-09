import { z } from 'zod'

// Mirrors the backend limits in app/modules/auth/schemas.py and app/models/user.py.
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128
export const NAME_MAX_LENGTH = 100

const emailField = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .pipe(z.email('Enter a valid email address.'))

export const nameField = z
  .string()
  .trim()
  .min(1, 'Enter your name.')
  .max(NAME_MAX_LENGTH, `Name must be at most ${String(NAME_MAX_LENGTH)} characters.`)

/** A password being chosen (register, change password); limits match the backend. */
export const newPasswordField = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${String(PASSWORD_MIN_LENGTH)} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${String(PASSWORD_MAX_LENGTH)} characters.`)

/** A password being checked (login, confirming a sensitive change). */
export const existingPasswordField = z
  .string()
  .min(1, 'Enter your password.')
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${String(PASSWORD_MAX_LENGTH)} characters.`)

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
