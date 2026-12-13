import type { Messages } from '@/i18n/messages'

import type { FillPlan } from './fill-suggestion'

export type SuggestionSource = 'receipt' | 'text'

/** What to tell the person after a form was filled in: check the values, and why the amount was
 * left empty if the currency differs. */
export function noticeLines(
  plan: FillPlan,
  source: SuggestionSource,
  { entrySuggestions: text }: Messages,
): string[] {
  const texts = source === 'receipt' ? text.receipt : text.quickEntry
  const lines = [plan.filled.length > 0 ? texts.checkValues : texts.nothingRead]
  if (plan.currencyMismatch) {
    const { suggestionCurrency, accountCurrency } = plan.currencyMismatch
    lines.push(text.receipt.currencyDiffers(suggestionCurrency, accountCurrency))
  }
  return lines
}
