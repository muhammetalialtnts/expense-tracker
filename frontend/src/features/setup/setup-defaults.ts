import { type CurrencyCode, isSupportedCurrency } from '@/lib/currencies'

const TURKISH_LIRA: CurrencyCode = 'TRY'
const EURO: CurrencyCode = 'EUR'
const POUND: CurrencyCode = 'GBP'
const US_DOLLAR: CurrencyCode = 'USD'

/** Zones whose country is clearly tied to one of the supported currencies. */
const CURRENCY_BY_ZONE: Readonly<Record<string, CurrencyCode>> = {
  'Europe/Istanbul': TURKISH_LIRA,
  'Asia/Istanbul': TURKISH_LIRA,
  'Europe/London': POUND,
  'Europe/Jersey': POUND,
  'Europe/Guernsey': POUND,
  'Europe/Isle_of_Man': POUND,
  'Pacific/Honolulu': US_DOLLAR,
  'Asia/Nicosia': EURO,
  'Atlantic/Azores': EURO,
  'Atlantic/Canary': EURO,
  'Atlantic/Madeira': EURO,
}

/** City zones of euro-zone countries (the ones with several zones are listed above). */
const EURO_ZONE_CITIES = [
  'Amsterdam',
  'Andorra',
  'Athens',
  'Berlin',
  'Bratislava',
  'Brussels',
  'Busingen',
  'Dublin',
  'Helsinki',
  'Lisbon',
  'Ljubljana',
  'Luxembourg',
  'Madrid',
  'Malta',
  'Mariehamn',
  'Monaco',
  'Nicosia',
  'Paris',
  'Riga',
  'Rome',
  'San_Marino',
  'Sofia',
  'Tallinn',
  'Vaduz',
  'Vatican',
  'Vienna',
  'Vilnius',
  'Zagreb',
]
const EURO_ZONES: ReadonlySet<string> = new Set(EURO_ZONE_CITIES.map((city) => `Europe/${city}`))

/** America/* zones in the United States; the rest of the continent uses other currencies. */
const US_ZONE_PATTERN =
  /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Yakutat|Metlakatla|Menominee|Adak|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)|US\/.+)$/

const CURRENCY_BY_REGION: Readonly<Record<string, CurrencyCode>> = {
  TR: TURKISH_LIRA,
  GB: POUND,
  US: US_DOLLAR,
  AT: EURO,
  BE: EURO,
  BG: EURO,
  HR: EURO,
  CY: EURO,
  EE: EURO,
  FI: EURO,
  FR: EURO,
  DE: EURO,
  GR: EURO,
  IE: EURO,
  IT: EURO,
  LV: EURO,
  LT: EURO,
  LU: EURO,
  MT: EURO,
  NL: EURO,
  PT: EURO,
  SK: EURO,
  SI: EURO,
  ES: EURO,
}

const REGION_PATTERN = /^[a-z]{2,3}-([a-z]{2})$/i

function currencyForZone(timeZone: string): CurrencyCode | undefined {
  if (EURO_ZONES.has(timeZone)) return EURO
  if (US_ZONE_PATTERN.test(timeZone)) return US_DOLLAR
  return CURRENCY_BY_ZONE[timeZone]
}

/** "tr-TR" → "TR". A bare language ("en") says nothing about the country, so it gives nothing. */
function regionOf(languageTag: string): string | undefined {
  return REGION_PATTERN.exec(languageTag)?.[1]?.toUpperCase()
}

function currencyForLanguages(languageTags: readonly string[]): CurrencyCode | undefined {
  for (const tag of languageTags) {
    const region = regionOf(tag)
    const currency = region === undefined ? undefined : CURRENCY_BY_REGION[region]
    if (currency !== undefined) return currency
  }
  return undefined
}

export interface SetupGuessInput {
  /** The zone the browser reports; unknown to the API's list or missing → the account's zone. */
  browserTimeZone: string | undefined
  /** The browser's preferred languages, most wanted first. */
  browserLanguages: readonly string[]
  /** Zones the time zone picker offers (and the API accepts). */
  knownTimeZones: readonly string[]
  account: { currency: string; timeZone: string }
}

export interface SetupGuess {
  currency: string
  timeZone: string
}

/**
 * Starting values for the setup steps. The currency follows the time zone, then the browser's
 * country, and falls back to what the account already has when neither is clear.
 */
export function guessSetupDefaults(input: SetupGuessInput): SetupGuess {
  const { browserTimeZone, browserLanguages, knownTimeZones, account } = input
  const isBrowserZoneKnown =
    browserTimeZone !== undefined && knownTimeZones.includes(browserTimeZone)
  const timeZone = isBrowserZoneKnown ? browserTimeZone : account.timeZone

  const guessedCurrency =
    (isBrowserZoneKnown ? currencyForZone(timeZone) : undefined) ??
    currencyForLanguages(browserLanguages)
  const currency =
    guessedCurrency !== undefined && isSupportedCurrency(guessedCurrency)
      ? guessedCurrency
      : account.currency
  return { currency, timeZone }
}
