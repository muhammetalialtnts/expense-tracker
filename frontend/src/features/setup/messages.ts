import type { Translation } from '@/i18n/types'

const en = {
  progress: (step: number, total: number) => `Step ${String(step)} of ${String(total)}`,
  back: 'Back',
  next: 'Next',
  skip: 'Skip',
  finish: 'Finish',
  skipSetup: 'Skip setup',
  laterHint: 'You can change all of this later in Settings.',
  saveFailed: 'Could not save this. Try again, or skip this step.',
  finishFailed: 'Could not finish the setup. Try again.',
  steps: {
    language: {
      title: 'Language',
      description: 'Choose the language of the app.',
    },
    currency: {
      title: 'Default currency',
      description: 'Used for new accounts and totals.',
    },
    timezone: {
      title: 'Time zone',
      description: 'Decides when your days and months start.',
    },
    theme: {
      title: 'Appearance',
      description: 'Light, dark, or the same as your device.',
    },
  },
}

const tr: Translation<typeof en> = {
  progress: (step, total) => `Adım ${String(step)}/${String(total)}`,
  back: 'Geri',
  next: 'İleri',
  skip: 'Atla',
  finish: 'Bitir',
  skipSetup: 'Kurulumu atla',
  laterHint: 'Bunların hepsini sonra Ayarlar’dan değiştirebilirsin.',
  saveFailed: 'Kaydedilemedi. Tekrar dene ya da bu adımı atla.',
  finishFailed: 'Kurulum tamamlanamadı. Tekrar dene.',
  steps: {
    language: {
      title: 'Dil',
      description: 'Uygulamayı hangi dilde kullanmak istediğini seç.',
    },
    currency: {
      title: 'Varsayılan para birimi',
      description: 'Yeni hesaplarda ve toplamlarda kullanılır.',
    },
    timezone: {
      title: 'Saat dilimi',
      description: 'Günlerinin ve aylarının ne zaman başladığını belirler.',
    },
    theme: {
      title: 'Görünüm',
      description: 'Açık, koyu ya da cihazınla aynı.',
    },
  },
}

export const setupMessages = { en, tr }
