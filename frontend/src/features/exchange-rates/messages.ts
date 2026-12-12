import type { Translation } from '@/i18n/types'

const en = {
  title: 'Exchange rates',
  asOf: (date: string) => `Rates of ${date}`,
  close: 'Hide exchange rates',
  closedToast: 'Exchange rates hidden. You can turn them back on in Settings.',
  setting: {
    description: 'From the central bank of Türkiye, in your default currency.',
    label: 'Show rates at the top of every page',
    hint: 'Saved in this browser.',
  },
}

const tr: Translation<typeof en> = {
  title: 'Döviz kurları',
  asOf: (date) => `${date} kurları`,
  close: 'Döviz kurlarını gizle',
  closedToast: 'Döviz kurları gizlendi. Ayarlar’dan tekrar açabilirsin.',
  setting: {
    description: 'Merkez Bankası verileriyle, varsayılan para biriminde.',
    label: 'Kurları her sayfanın üstünde göster',
    hint: 'Bu tarayıcıda saklanır.',
  },
}

export const exchangeRatesMessages = { en, tr }
