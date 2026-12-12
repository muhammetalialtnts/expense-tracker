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
  view: {
    label: 'Show amounts as',
    separate: 'Separate currencies',
    converted: (currency: string) => `One total in ${currency}`,
    /** Read aloud in place of the "≈" sign. */
    approximately: 'approximately',
    notice: (currency: string, date: string) =>
      `Converted to ${currency}. Newest rate used: ${date}. Amounts marked ≈ are approximate.`,
    noticeWithoutDate: (currency: string) => `In ${currency}. Amounts marked ≈ are approximate.`,
    missing: (currencies: string) =>
      `Not in the total: ${currencies}. There is no exchange rate for them yet.`,
    noRatesTitle: 'No total to show yet',
    noRatesDescription: (currency: string, currencies: string) =>
      `There is no exchange rate for ${currencies} yet, so it cannot be turned into ${currency}. Nothing is added up until rates arrive.`,
    backToSeparate: 'Show separate currencies',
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
  view: {
    label: 'Tutarları şöyle göster',
    separate: 'Para birimleri ayrı',
    converted: (currency) => `Tek toplam (${currency})`,
    approximately: 'yaklaşık',
    notice: (currency, date) =>
      `Tutarlar ${currency} cinsine çevrildi. Kullanılan en yeni kur: ${date}. ≈ işaretli tutarlar yaklaşıktır.`,
    noticeWithoutDate: (currency) => `Tutarlar ${currency} cinsinden. ≈ işaretliler yaklaşıktır.`,
    missing: (currencies) => `Toplama katılmayanlar: ${currencies}. Bunların kuru henüz yok.`,
    noRatesTitle: 'Gösterilecek toplam yok',
    noRatesDescription: (currency, currencies) =>
      `${currencies} için henüz kur yok, bu yüzden ${currency} cinsine çevrilemiyor. Kurlar gelene kadar hiçbir şey toplanmaz.`,
    backToSeparate: 'Para birimlerini ayrı göster',
  },
}

export const exchangeRatesMessages = { en, tr }
