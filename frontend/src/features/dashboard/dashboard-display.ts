/** Display rules for the dashboard cards: pure, so they are unit tested on their own. */

import { currentLocale } from '@/i18n/current'

export type KpiMetric = 'income' | 'expense' | 'net'

/** Whether a change is good news, bad news, or neither. Drives the colour, never the only cue. */
export type ChangeTone = 'positive' | 'negative' | 'neutral'

/** Shown when there is no previous value to compare with (the API sends `null`). */
export const NO_CHANGE_TEXT = '—'

const PERCENT_DIVISOR = 100

/** A whole percent from the API → `"85%"` in the reader's locale (some write `"%85"`). */
export function formatPercent(
  percent: number,
  locale?: string,
  signDisplay: Intl.NumberFormatOptions['signDisplay'] = 'auto',
): string {
  // Intl expects a ratio; dividing a whole percent is display only, never money.
  return new Intl.NumberFormat(locale ?? currentLocale(), {
    style: 'percent',
    signDisplay,
    maximumFractionDigits: 0,
  }).format(percent / PERCENT_DIVISOR)
}

/** `12` → `"+12%"`, `-5` → `"-5%"`, `0` → `"0%"`, `null` → `"—"`. */
export function formatPercentChange(percent: number | null, locale?: string): string {
  if (percent === null) return NO_CHANGE_TEXT
  return formatPercent(percent, locale, 'exceptZero')
}

/** More income or net is good; more expense is bad. No comparison or no change is neutral. */
export function changeTone(metric: KpiMetric, percent: number | null): ChangeTone {
  if (percent === null || percent === 0) return 'neutral'
  const isUp = percent > 0
  const isUpGood = metric !== 'expense'
  return isUp === isUpGood ? 'positive' : 'negative'
}

export type BudgetStatus = 'ok' | 'warning' | 'danger'

/** At this share of the budget the bar turns to a warning. */
export const BUDGET_WARNING_PERCENT = 80

/**
 * Danger means overspent. `percent_used` is rounded down (100.4% reads 100), so overspending is
 * detected from `remaining_minor`, as the API docs advise.
 */
export function budgetStatus(percentUsed: number, remainingMinor: number): BudgetStatus {
  if (remainingMinor < 0) return 'danger'
  if (percentUsed >= BUDGET_WARNING_PERCENT) return 'warning'
  return 'ok'
}

const PROGRESS_MAX = 100

/** The bar stops at full; the text shows the real percent. */
export function budgetBarValue(percentUsed: number): number {
  return Math.min(Math.max(percentUsed, 0), PROGRESS_MAX)
}
