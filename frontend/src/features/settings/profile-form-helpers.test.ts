import { testUser } from '@/test/api-mock'

import { getChangedFields, getCurrencyOptions, getTimeZoneOptions } from './profile-form-helpers'

describe('getChangedFields', () => {
  const saved = { name: 'Ada Lovelace', default_currency: 'EUR', timezone: 'Europe/London' }

  it('is empty when nothing changed', () => {
    expect(getChangedFields(saved, testUser)).toEqual({})
  })

  it('keeps only the fields that differ', () => {
    const values = { ...saved, default_currency: 'TRY', timezone: 'Europe/Istanbul' }

    expect(getChangedFields(values, testUser)).toEqual({
      default_currency: 'TRY',
      timezone: 'Europe/Istanbul',
    })
  })
})

describe('getCurrencyOptions', () => {
  it('labels each code with its name', () => {
    expect(getCurrencyOptions()).toContainEqual({ value: 'TRY', label: 'TRY — Turkish Lira' })
  })
})

describe('getTimeZoneOptions', () => {
  it('makes zones searchable by their words', () => {
    const newYork = getTimeZoneOptions('UTC').find((option) => option.value === 'America/New_York')

    expect(newYork).toEqual({
      value: 'America/New_York',
      label: 'America/New_York',
      keywords: ['America New York'],
    })
  })

  it("keeps the user's zone when the browser does not list it", () => {
    const options = getTimeZoneOptions('Mars/Olympus_Mons')

    expect(options[0]?.value).toBe('Mars/Olympus_Mons')
    expect(options.filter((option) => option.value === 'UTC')).toHaveLength(1)
  })
})
