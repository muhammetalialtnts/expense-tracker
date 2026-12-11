import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

import { currentMessages } from '@/i18n/current'
import { ApiError, NETWORK_ERROR_CODE } from '@/lib/api-client'

export const AuthErrorCode = {
  invalidCredentials: 'INVALID_CREDENTIALS',
  emailAlreadyRegistered: 'EMAIL_ALREADY_REGISTERED',
  invalidPassword: 'INVALID_PASSWORD',
  rateLimited: 'RATE_LIMITED',
  validation: 'VALIDATION_ERROR',
} as const

/** Form-level message for an error code, in the active language; generic when unknown. */
function formMessage(code: string): string {
  const { common, auth } = currentMessages()
  const messages: Record<string, string> = {
    [AuthErrorCode.invalidCredentials]: auth.errors.invalidCredentials,
    [AuthErrorCode.invalidPassword]: auth.errors.invalidPassword,
    [AuthErrorCode.rateLimited]: common.errors.rateLimited,
    [NETWORK_ERROR_CODE]: common.errors.network,
  }
  return messages[code] ?? common.errors.generic
}

/** Backend validation details name fields like `body.email`. */
const BODY_FIELD_PREFIX = 'body.'

/** Put an error code on one field instead of the form, e.g. `INVALID_PASSWORD` → `current_password`. */
export type CodeFieldErrors<Field extends string> = Partial<
  Record<string, { field: Field; message: string }>
>

export interface ServerFormErrors<Field extends string> {
  fields: Partial<Record<Field, string>>
  /** Shown above the submit button when the error does not belong to one field. */
  form: string | null
}

function readFieldErrors<Field extends string>(
  error: ApiError,
  fieldNames: readonly Field[],
): Partial<Record<Field, string>> {
  const fields: Partial<Record<Field, string>> = {}
  for (const detail of error.details ?? []) {
    const { field, message } = detail
    if (typeof field !== 'string' || typeof message !== 'string') continue
    const name = fieldNames.find((candidate) => field === `${BODY_FIELD_PREFIX}${candidate}`)
    if (name) fields[name] = message
  }
  return fields
}

/** Turn a failed API call into messages for the form's fields and the form itself. */
export function toServerFormErrors<Field extends string>(
  error: unknown,
  fieldNames: readonly Field[],
  codeFields: CodeFieldErrors<Field> = {},
): ServerFormErrors<Field> {
  if (!(error instanceof ApiError))
    return { fields: {}, form: currentMessages().common.errors.generic }

  const codeField = codeFields[error.code]
  if (codeField && fieldNames.includes(codeField.field)) {
    const fields: Partial<Record<Field, string>> = {}
    fields[codeField.field] = codeField.message
    return { fields, form: null }
  }

  if (error.code === AuthErrorCode.emailAlreadyRegistered) {
    const emailField = fieldNames.find((name) => name === 'email')
    if (emailField) {
      const fields: Partial<Record<Field, string>> = {}
      fields[emailField] = currentMessages().auth.errors.emailTaken
      return { fields, form: null }
    }
  }
  if (error.code === AuthErrorCode.validation) {
    const fields = readFieldErrors(error, fieldNames)
    if (Object.keys(fields).length > 0) return { fields, form: null }
  }
  return { fields: {}, form: formMessage(error.code) }
}

/** react-hook-form key for errors that belong to the whole form (`formState.errors.root.server`). */
export const SERVER_ERROR_KEY = 'root.server' as const
const SERVER_ERROR_TYPE = 'server'

/** Show a failed submit on the form: field messages (focusing the first) or one form message. */
export function applyServerErrors<Values extends FieldValues>(
  setError: UseFormSetError<Values>,
  error: unknown,
  fieldNames: readonly Path<Values>[],
  codeFields: CodeFieldErrors<Path<Values>> = {},
): void {
  const { fields, form } = toServerFormErrors(error, fieldNames, codeFields)
  if (form !== null) setError(SERVER_ERROR_KEY, { type: SERVER_ERROR_TYPE, message: form })

  const firstField = fieldNames.find((name) => fields[name] !== undefined)
  for (const name of fieldNames) {
    const message = fields[name]
    if (message === undefined) continue
    setError(name, { type: SERVER_ERROR_TYPE, message }, { shouldFocus: name === firstField })
  }
}
