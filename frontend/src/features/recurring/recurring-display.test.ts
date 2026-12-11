import { ApiError, NETWORK_ERROR_CODE } from '@/lib/api-client'

import { formatFrequency } from './recurring-display'
import { recurringErrorMessage } from './recurring-errors'

describe('formatFrequency', () => {
  it.each([
    ['daily', 1, 'Every day'],
    ['daily', 3, 'Every 3 days'],
    ['weekly', 1, 'Every week'],
    ['weekly', 2, 'Every 2 weeks'],
    ['monthly', 1, 'Every month'],
    ['monthly', 6, 'Every 6 months'],
    ['yearly', 1, 'Every year'],
    ['yearly', 366, 'Every 366 years'],
  ] as const)('%s every %i → %s', (frequency, interval, expected) => {
    expect(formatFrequency(frequency, interval)).toBe(expected)
  })
})

describe('recurringErrorMessage', () => {
  it.each([
    ['RECURRING_PAYMENT_NOT_ACTIVE', /no longer active/],
    ['RECURRING_PAYMENT_NOT_PAUSED', /isn’t paused/],
    ['OCCURRENCE_ALREADY_POSTED', /already been paid/],
  ])('explains %s', (code, expected) => {
    expect(recurringErrorMessage(new ApiError(409, code, code))).toMatch(expected)
  })

  it('passes on the API’s explanation of an invalid payment', () => {
    const error = new ApiError(422, 'INVALID_RECURRING_PAYMENT', 'The schedule has no due date')
    expect(recurringErrorMessage(error)).toBe('The schedule has no due date')
  })

  it('falls back to the shared messages', () => {
    expect(recurringErrorMessage(new ApiError(0, NETWORK_ERROR_CODE, 'offline'))).toMatch(
      /Could not reach the server/,
    )
    expect(recurringErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.')
  })
})
