/**
 * Budget months, written `"YYYY-MM"` like the API. Pure string and integer arithmetic: a month is
 * never turned into a local `Date`, so time zones and daylight saving can't shift it.
 */

import { currentLocale } from '@/i18n/current'

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/
const MONTHS_PER_YEAR = 12
/** The API's `date` range; months outside it can't be stored. */
const FIRST_YEAR = 1
const LAST_YEAR = 9999

/** The URL parameter that holds the shown month. */
export const MONTH_PARAM = 'month'

/** `"2026-12"` → `true`; `"2026-13"`, `"2026-1"` → `false`. */
export function isMonth(value: string): boolean {
  const match = MONTH_PATTERN.exec(value)
  if (!match) return false
  const year = Number(match[1])
  return year >= FIRST_YEAR && year <= LAST_YEAR
}

/** The month of an ISO calendar date: `"2026-12-11"` → `"2026-12"`. */
export function monthOfDate(isoDate: string): string {
  return isoDate.slice(0, 'YYYY-MM'.length)
}

function toMonthIndex(month: string): number {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number)
  return year * MONTHS_PER_YEAR + (monthNumber - 1)
}

function fromMonthIndex(index: number): string {
  const year = Math.floor(index / MONTHS_PER_YEAR)
  const monthNumber = index - year * MONTHS_PER_YEAR + 1
  return `${String(year).padStart(4, '0')}-${String(monthNumber).padStart(2, '0')}`
}

/** `addMonths("2026-12", 1)` → `"2027-01"`; negative steps go back. */
export function addMonths(month: string, delta: number): string {
  return fromMonthIndex(toMonthIndex(month) + delta)
}

/** `"2026-12"` → `"December 2026"` (in the interface language). */
export function formatMonth(month: string, locale?: string): string {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number)
  // A UTC date formatted in UTC: the calendar month can't drift whatever the browser's zone.
  return new Intl.DateTimeFormat(locale ?? currentLocale(), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)))
}

/** The month in the URL, or `currentMonth` when it is missing or not a valid month. */
export function readMonthParam(params: URLSearchParams, currentMonth: string): string {
  const value = params.get(MONTH_PARAM)
  return value !== null && isMonth(value) ? value : currentMonth
}

/** The URL query for `month`; the current month is left out so `/budgets` always means "now". */
export function toMonthSearchParams(month: string, currentMonth: string): URLSearchParams {
  const params = new URLSearchParams()
  if (month !== currentMonth) params.set(MONTH_PARAM, month)
  return params
}
