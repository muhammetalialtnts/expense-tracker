import { type SetupGuessInput, guessSetupDefaults } from './setup-defaults'

const KNOWN_ZONES = [
  'UTC',
  'Europe/Istanbul',
  'Europe/Berlin',
  'Europe/London',
  'Europe/Zurich',
  'America/New_York',
  'America/Indiana/Indianapolis',
  'America/Sao_Paulo',
  'America/Toronto',
  'Pacific/Honolulu',
]

function guess(overrides: Partial<SetupGuessInput>) {
  return guessSetupDefaults({
    browserTimeZone: undefined,
    browserLanguages: [],
    knownTimeZones: KNOWN_ZONES,
    account: { currency: 'USD', timeZone: 'UTC' },
    ...overrides,
  })
}

describe('guessSetupDefaults', () => {
  it.each([
    ['Europe/Istanbul', 'TRY'],
    ['Europe/Berlin', 'EUR'],
    ['Europe/London', 'GBP'],
    ['America/New_York', 'USD'],
    ['America/Indiana/Indianapolis', 'USD'],
    ['Pacific/Honolulu', 'USD'],
  ])('takes the currency of %s: %s', (browserTimeZone, currency) => {
    expect(guess({ browserTimeZone })).toEqual({ currency, timeZone: browserTimeZone })
  })

  it('keeps the account currency when the zone says nothing clear', () => {
    const result = guess({
      browserTimeZone: 'Europe/Zurich',
      account: { currency: 'CHF', timeZone: 'UTC' },
    })

    expect(result).toEqual({ currency: 'CHF', timeZone: 'Europe/Zurich' })
  })

  it('does not call every American zone dollars', () => {
    const result = guess({
      browserTimeZone: 'America/Sao_Paulo',
      account: { currency: 'BRL', timeZone: 'UTC' },
    })

    expect(result.currency).toBe('BRL')
  })

  it('falls back to the browser country when the zone is unclear', () => {
    expect(guess({ browserTimeZone: 'Europe/Zurich', browserLanguages: ['de-DE'] }).currency).toBe(
      'EUR',
    )
    expect(guess({ browserTimeZone: undefined, browserLanguages: ['tr-TR'] }).currency).toBe('TRY')
  })

  it('does not guess a country from a bare language', () => {
    const result = guess({
      browserLanguages: ['en', 'tr'],
      account: { currency: 'JPY', timeZone: 'UTC' },
    })

    expect(result.currency).toBe('JPY')
  })

  it('prefers the zone over the language', () => {
    const result = guess({ browserTimeZone: 'Europe/Istanbul', browserLanguages: ['en-US'] })

    expect(result.currency).toBe('TRY')
  })

  it('uses the account zone when the browser zone is missing or not accepted', () => {
    const account = { currency: 'EUR', timeZone: 'Europe/Berlin' }

    expect(guess({ browserTimeZone: undefined, account })).toEqual({
      currency: 'EUR',
      timeZone: 'Europe/Berlin',
    })
    expect(guess({ browserTimeZone: 'Mars/Olympus', account })).toEqual({
      currency: 'EUR',
      timeZone: 'Europe/Berlin',
    })
  })

  it('ignores a zone that is not accepted when picking the currency', () => {
    const result = guess({ browserTimeZone: 'Europe/Rome' })

    expect(result).toEqual({ currency: 'USD', timeZone: 'UTC' })
  })
})
