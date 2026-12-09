import { ApiError, NETWORK_ERROR_CODE } from '@/lib/api-client'

import { toServerFormErrors } from './form-errors'

const FIELDS = ['name', 'email', 'password'] as const

describe('toServerFormErrors', () => {
  it('puts a duplicate email on the email field', () => {
    const error = new ApiError(409, 'EMAIL_ALREADY_REGISTERED', 'taken')

    expect(toServerFormErrors(error, FIELDS)).toEqual({
      fields: { email: 'An account with this email already exists.' },
      form: null,
    })
  })

  it('maps validation details to the matching fields', () => {
    const details = [
      { field: 'body.password', message: 'String should have at least 8 characters' },
      { field: 'body.unknown', message: 'ignored' },
    ]
    const error = new ApiError(422, 'VALIDATION_ERROR', 'invalid', details)

    expect(toServerFormErrors(error, FIELDS)).toEqual({
      fields: { password: 'String should have at least 8 characters' },
      form: null,
    })
  })

  it.each([
    ['INVALID_CREDENTIALS', 401, 'Incorrect email or password.'],
    ['RATE_LIMITED', 429, 'Too many attempts. Please wait a minute and try again.'],
    [NETWORK_ERROR_CODE, 0, 'Could not reach the server. Check your connection and try again.'],
    ['SOMETHING_ELSE', 500, 'Something went wrong. Please try again.'],
  ])('shows %s as a form-level message', (code, status, message) => {
    const error = new ApiError(status, code, 'backend text')

    expect(toServerFormErrors(error, FIELDS)).toEqual({ fields: {}, form: message })
  })

  it('puts a code on the field the caller names', () => {
    const error = new ApiError(400, 'INVALID_PASSWORD', 'wrong')
    const codeFields = { INVALID_PASSWORD: { field: 'password', message: 'Wrong.' } } as const

    expect(toServerFormErrors(error, FIELDS, codeFields)).toEqual({
      fields: { password: 'Wrong.' },
      form: null,
    })
  })

  it('shows INVALID_PASSWORD as a form message when no field is named for it', () => {
    const error = new ApiError(400, 'INVALID_PASSWORD', 'wrong')

    expect(toServerFormErrors(error, FIELDS)).toEqual({ fields: {}, form: 'Incorrect password.' })
  })

  it('falls back to a generic message for unexpected errors', () => {
    expect(toServerFormErrors(new Error('boom'), FIELDS).form).toBe(
      'Something went wrong. Please try again.',
    )
  })
})
