import { chartMessages } from '@/components/charts/messages'
import { accountsMessages } from '@/features/accounts/messages'
import { aiMessages } from '@/features/ai/messages'
import { assistantMessages } from '@/features/assistant/messages'
import { authMessages } from '@/features/auth/messages'
import { budgetsMessages } from '@/features/budgets/messages'
import { categoriesMessages } from '@/features/categories/messages'
import { dashboardMessages } from '@/features/dashboard/messages'
import { emailSettingsMessages } from '@/features/email-settings/messages'
import { entrySuggestionsMessages } from '@/features/entry-suggestions/messages'
import { exchangeRatesMessages } from '@/features/exchange-rates/messages'
import { productsMessages } from '@/features/products/messages'
import { goalsMessages } from '@/features/goals/messages'
import { householdsMessages } from '@/features/households/messages'
import { notificationsMessages } from '@/features/notifications/messages'
import { receiptsMessages } from '@/features/receipts/messages'
import { recurringMessages } from '@/features/recurring/messages'
import { reportsMessages } from '@/features/reports/messages'
import { semanticSearchMessages } from '@/features/semantic-search/messages'
import { settingsMessages } from '@/features/settings/messages'
import { setupMessages } from '@/features/setup/messages'
import { subscriptionsMessages } from '@/features/subscriptions/messages'
import { tagsMessages } from '@/features/tags/messages'
import { transactionsMessages } from '@/features/transactions/messages'

import { commonMessages } from './common-messages'
import type { Language } from './language'
import { shellMessages } from './shell-messages'
import type { Translation } from './types'

const en = {
  common: commonMessages.en,
  shell: shellMessages.en,
  charts: chartMessages.en,
  auth: authMessages.en,
  settings: settingsMessages.en,
  setup: setupMessages.en,
  accounts: accountsMessages.en,
  categories: categoriesMessages.en,
  transactions: transactionsMessages.en,
  tags: tagsMessages.en,
  receipts: receiptsMessages.en,
  exchangeRates: exchangeRatesMessages.en,
  notifications: notificationsMessages.en,
  recurring: recurringMessages.en,
  subscriptions: subscriptionsMessages.en,
  budgets: budgetsMessages.en,
  goals: goalsMessages.en,
  products: productsMessages.en,
  households: householdsMessages.en,
  dashboard: dashboardMessages.en,
  reports: reportsMessages.en,
  ai: aiMessages.en,
  emailSettings: emailSettingsMessages.en,
  semanticSearch: semanticSearchMessages.en,
  assistant: assistantMessages.en,
  entrySuggestions: entrySuggestionsMessages.en,
}

/** Every interface text, by area. The English dictionary defines the shape the others follow. */
export type Messages = Translation<typeof en>

const tr: Messages = {
  common: commonMessages.tr,
  shell: shellMessages.tr,
  charts: chartMessages.tr,
  auth: authMessages.tr,
  settings: settingsMessages.tr,
  setup: setupMessages.tr,
  accounts: accountsMessages.tr,
  categories: categoriesMessages.tr,
  transactions: transactionsMessages.tr,
  tags: tagsMessages.tr,
  receipts: receiptsMessages.tr,
  exchangeRates: exchangeRatesMessages.tr,
  notifications: notificationsMessages.tr,
  recurring: recurringMessages.tr,
  subscriptions: subscriptionsMessages.tr,
  budgets: budgetsMessages.tr,
  goals: goalsMessages.tr,
  products: productsMessages.tr,
  households: householdsMessages.tr,
  dashboard: dashboardMessages.tr,
  reports: reportsMessages.tr,
  ai: aiMessages.tr,
  emailSettings: emailSettingsMessages.tr,
  semanticSearch: semanticSearchMessages.tr,
  assistant: assistantMessages.tr,
  entrySuggestions: entrySuggestionsMessages.tr,
}

export const MESSAGES: Record<Language, Messages> = { en, tr }
