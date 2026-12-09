import type { ComboboxOption } from '@/components/form/combobox-field'
import type { User } from '@/features/auth/api'
import { getTimeZones } from '@/lib/timezones'

import type { ProfileUpdate } from './api'
import type { ProfileFormValues } from './schemas'

const TIME_ZONE_WORD_SEPARATOR = /[/_]/g

/**
 * Every browser time zone, searchable with spaces ("new york"). The user's saved zone is kept even
 * if this browser does not list it, so the form never shows an empty value.
 */
export function getTimeZoneOptions(currentTimeZone: string): ComboboxOption[] {
  const zones = getTimeZones()
  if (!zones.includes(currentTimeZone)) zones.unshift(currentTimeZone)
  return zones.map((zone) => ({
    value: zone,
    label: zone,
    keywords: [zone.replace(TIME_ZONE_WORD_SEPARATOR, ' ')],
  }))
}

export const PROFILE_FIELDS = ['name', 'default_currency', 'timezone'] as const

export function toProfileFormValues(user: User): ProfileFormValues {
  return { name: user.name, default_currency: user.default_currency, timezone: user.timezone }
}

/** Only what differs from the saved user, so PATCH never rewrites untouched fields. */
export function getChangedFields(values: ProfileFormValues, user: User): ProfileUpdate {
  const changes: ProfileUpdate = {}
  for (const field of PROFILE_FIELDS) {
    if (values[field] !== user[field]) changes[field] = values[field]
  }
  return changes
}
