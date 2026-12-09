const UTC = 'UTC'

/**
 * IANA time zones the browser knows, sorted, always including "UTC" (some engines leave it out of
 * `supportedValuesOf`). The backend validates the chosen value with `parse_timezone`.
 */
export function getTimeZones(): string[] {
  const zones = new Set(Intl.supportedValuesOf('timeZone'))
  zones.add(UTC)
  return [...zones].sort((a, b) => a.localeCompare(b))
}
