import { authMessages } from '@/features/auth/messages'
import { settingsMessages } from '@/features/settings/messages'

import { commonMessages } from './common-messages'
import type { Language } from './language'
import { shellMessages } from './shell-messages'
import type { Translation } from './types'

const en = {
  common: commonMessages.en,
  shell: shellMessages.en,
  auth: authMessages.en,
  settings: settingsMessages.en,
}

/** Every interface text, by area. The English dictionary defines the shape the others follow. */
export type Messages = Translation<typeof en>

const tr: Messages = {
  common: commonMessages.tr,
  shell: shellMessages.tr,
  auth: authMessages.tr,
  settings: settingsMessages.tr,
}

export const MESSAGES: Record<Language, Messages> = { en, tr }
