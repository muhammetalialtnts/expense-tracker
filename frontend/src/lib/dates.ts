/**
 * Calendar-date helpers. The API sends calendar dates as ISO strings (`"2026-03-31"`); these never
 * pass through `new Date("2026-03-31")`, which would read them as UTC midnight and can show the
 * previous day in western time zones.
 */

import { currentLocale } from '@/i18n/current'

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** `"2026-02-30"` → `false`: right shape and a real calendar day. */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value)
  if (!match) return false
  const [, year, month, day] = match.map(Number)
  const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day ?? 0))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day
  )
}

/** Today's calendar date in an IANA time zone (the user's, not the browser's). */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** A date picked in a calendar (local midnight) → `"YYYY-MM-DD"`. */
export function localDateToIso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${String(date.getFullYear())}-${month}-${day}`
}

/** `"YYYY-MM-DD"` → local midnight, for calendar components. */
export function isoToLocalDate(iso: string): Date {
  const [year = 0, month = 1, day = 1] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** `"2026-03-31"` → `"31 Mar 2026"` (in the interface language). */
export function formatIsoDate(iso: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale ?? currentLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(isoToLocalDate(iso))
}

/** `"2026-03-01"` → `"Mar 2026"`, for monthly chart buckets. */
export function formatIsoMonth(iso: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale ?? currentLocale(), {
    month: 'short',
    year: 'numeric',
  }).format(isoToLocalDate(iso))
}

/** `"2026-03-31"` → `"31 Mar"`, for daily chart points where the year is clear from context. */
export function formatIsoDayMonth(iso: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale ?? currentLocale(), {
    day: 'numeric',
    month: 'short',
  }).format(isoToLocalDate(iso))
}

/** `"2026-12-12"` → `"Saturday"`. */
export function formatIsoWeekday(iso: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale ?? currentLocale(), { weekday: 'long' }).format(
    isoToLocalDate(iso),
  )
}

/** `"2026-12-12"` → `"December 12"`, for a day that comes back every year. */
export function formatIsoYearDay(iso: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale ?? currentLocale(), {
    day: 'numeric',
    month: 'long',
  }).format(isoToLocalDate(iso))
}

/** A timestamp in the user's time zone: `"2026-12-12T13:40:00Z"` → `"Dec 12, 2026, 4:40 PM"`. */
export function formatTimestamp(timestamp: string, timeZone: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale ?? currentLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(timestamp))
}
