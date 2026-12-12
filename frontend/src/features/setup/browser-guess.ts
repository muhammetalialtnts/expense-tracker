import type { User } from '@/features/auth/api'
import { getTimeZones } from '@/lib/timezones'

import { guessSetupDefaults } from './setup-defaults'
import type { SetupDrafts } from './step-types'

function browserTimeZone(): string | undefined {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

function browserLanguages(): readonly string[] {
  return navigator.languages.length > 0 ? navigator.languages : [navigator.language]
}

/** The starting values for this browser and account: what the setup steps show before any change. */
export function guessForUser(user: User): SetupDrafts {
  return guessSetupDefaults({
    browserTimeZone: browserTimeZone(),
    browserLanguages: browserLanguages(),
    knownTimeZones: getTimeZones(),
    account: { currency: user.default_currency, timeZone: user.timezone },
  })
}
