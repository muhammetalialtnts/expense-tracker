import { z } from 'zod'

import type { Account } from '@/features/accounts/api'
import {
  amountMessage,
  NAME_MAX_LENGTH,
  parsePositiveAmount,
} from '@/features/recurring/recurring-form'
import { FREQUENCIES } from '@/features/recurring/recurring-display'
import { getActiveLanguage, localized } from '@/i18n/current'
import { isIsoDate } from '@/lib/dates'
import { minorUnitsToDecimalString } from '@/lib/money'

import type {
  Catalogue,
  CataloguePlan,
  CatalogueService,
  SubscriptionCategoryKey,
  SubscriptionCreate,
} from './api'

export const SUBSCRIPTION_CATEGORIES = [
  'streaming',
  'music',
  'gaming',
  'cloud',
  'ai',
  'education',
  'productivity',
  'other',
] as const satisfies readonly SubscriptionCategoryKey[]

export const SUBSCRIPTION_FIELDS = [
  'name',
  'category',
  'plan_id',
  'account_id',
  'amount',
  'frequency',
  'start_date',
  'auto_post',
] as const

const DEFAULT_INTERVAL = 1

const baseSchema = z.object({
  /** For a catalogue service it is filled in from the service and plan. */
  name: z
    .string()
    .trim()
    .min(
      1,
      localized((m) => m.common.validation.enterName),
    )
    .max(
      NAME_MAX_LENGTH,
      localized((m) => m.common.validation.maxCharacters(NAME_MAX_LENGTH)),
    ),
  /** Only sent for the user's own service; a catalogue service has its own. */
  category: z.enum(SUBSCRIPTION_CATEGORIES),
  /** Empty for the user's own service. */
  plan_id: z.string(),
  account_id: z.string().min(
    1,
    localized((m) => m.common.validation.chooseAccount),
  ),
  /** As typed, e.g. "12.50". */
  amount: z.string(),
  frequency: z.enum(FREQUENCIES),
  start_date: z.string().refine(
    isIsoDate,
    localized((m) => m.common.validation.chooseDate),
  ),
  auto_post: z.boolean(),
})

export type SubscriptionFormValues = z.infer<typeof baseSchema>

function findCurrency(accounts: readonly Account[], accountId: string): string | undefined {
  return accounts.find((account) => account.id === accountId)?.currency
}

/** The amount's allowed decimals depend on the chosen account's currency. */
export function makeSubscriptionSchema(accounts: readonly Account[]) {
  return baseSchema.superRefine((values, context) => {
    const currency = findCurrency(accounts, values.account_id)
    if (currency && parsePositiveAmount(values.amount, currency) === null) {
      context.addIssue({ code: 'custom', path: ['amount'], message: amountMessage(currency) })
    }
  })
}

/** A catalogue name in the interface language. */
export function localizedName(name: CataloguePlan['name']): string {
  return name[getActiveLanguage()]
}

export function findPlan(
  service: CatalogueService | null,
  planId: string,
): CataloguePlan | undefined {
  return service?.plans.find((plan) => plan.id === planId)
}

/** "Netflix Standard": how the subscription is called in the list. */
export function subscriptionName(service: CatalogueService, plan: CataloguePlan): string {
  return `${service.name} ${localizedName(plan.name)}`
}

/** The plan's price as typed text; empty when it is unknown or in another currency. */
export function suggestedAmount(
  plan: CataloguePlan | undefined,
  catalogueCurrency: string,
  accountCurrency: string | undefined,
): string {
  const price = plan?.amount_minor ?? null
  if (price === null || accountCurrency !== catalogueCurrency) return ''
  return minorUnitsToDecimalString(price, catalogueCurrency)
}

/** `service` is `null` for a service of the user's own. */
export function toSubscriptionFormValues(
  service: CatalogueService | null,
  catalogue: Catalogue,
  accounts: readonly Account[],
  today: string,
): SubscriptionFormValues {
  const active = accounts.filter((account) => !account.is_archived)
  // Catalogue prices are in one currency, so an account in it needs no conversion.
  const account = active.find((candidate) => candidate.currency === catalogue.currency) ?? active[0]
  const plan = service?.plans[0]
  return {
    name: service && plan ? subscriptionName(service, plan) : '',
    category: service?.category ?? 'other',
    plan_id: plan?.id ?? '',
    account_id: account?.id ?? '',
    amount: suggestedAmount(plan, catalogue.currency, account?.currency),
    frequency: plan?.frequency ?? 'monthly',
    start_date: today,
    // Subscriptions are charged on their own, so recording them by hand would be a chore.
    auto_post: true,
  }
}

export function toSubscriptionCreate(
  values: SubscriptionFormValues,
  service: CatalogueService | null,
  accounts: readonly Account[],
): SubscriptionCreate {
  const currency = findCurrency(accounts, values.account_id)
  return {
    name: values.name,
    ...(service
      ? { service_id: service.id, plan_id: values.plan_id }
      : { category: values.category }),
    language: getActiveLanguage(),
    account_id: values.account_id,
    // The schema already checked the amount against this account's currency.
    amount_minor: currency ? (parsePositiveAmount(values.amount, currency) ?? 0) : 0,
    frequency: values.frequency,
    interval: findPlan(service, values.plan_id)?.interval ?? DEFAULT_INTERVAL,
    start_date: values.start_date,
    auto_post: values.auto_post,
  }
}
