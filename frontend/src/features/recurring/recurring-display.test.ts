import { ApiError, NETWORK_ERROR_CODE } from '@/lib/api-client'

import { setActiveLanguage } from '@/i18n/current'

import { describeSchedule, formatFrequency } from './recurring-display'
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

describe('describeSchedule', () => {
  const today = '2026-12-12'

  it.each([
    ['daily', 3, '2027-01-01', 'Every 3 days. First payment: Jan 1, 2027.'],
    ['weekly', 1, '2026-12-12', 'Every week, on Saturday. First payment: Dec 12, 2026.'],
    ['monthly', 1, '2027-01-01', 'Every month, on day 1. First payment: Jan 1, 2027.'],
    [
      'monthly',
      3,
      '2027-01-31',
      'Every 3 months, on day 31. In shorter months, on the last day. First payment: Jan 31, 2027.',
    ],
    ['yearly', 1, '2027-03-05', 'Every year, on March 5. First payment: Mar 5, 2027.'],
    ['monthly', 1, '2026-12-01', 'Every month, on day 1. Payments before today are not added.'],
  ] as const)('%s every %i from %s', (frequency, interval, startDate, expected) => {
    expect(describeSchedule({ frequency, interval, startDate, today })).toBe(expected)
  })

  it('reads naturally in Turkish', () => {
    setActiveLanguage('tr')
    const schedule = { frequency: 'monthly', interval: 1, startDate: '2027-01-01', today } as const
    expect(describeSchedule(schedule)).toBe('Her ay, ayın 1. günü ödenir. İlk ödeme: 1 Oca 2027.')
  })

  it('is empty while the interval or date is not valid', () => {
    const schedule = { frequency: 'monthly', interval: 1, startDate: today, today } as const
    expect(describeSchedule({ ...schedule, interval: null })).toBe('')
    expect(describeSchedule({ ...schedule, startDate: '' })).toBe('')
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
