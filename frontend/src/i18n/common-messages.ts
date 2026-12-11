import type { Translation } from './types'

/** Words used all over the app: buttons, shared form errors and generic failures. */
const en = {
  cancel: 'Cancel',
  tryAgain: 'Try again',
  saving: 'Saving…',
  saveChanges: 'Save changes',
  deleting: 'Deleting…',
  delete: 'Delete',
  edit: 'Edit',
  close: 'Close',
  total: 'Total',
  errors: {
    generic: 'Something went wrong. Please try again.',
    network: 'Could not reach the server. Check your connection and try again.',
    rateLimited: 'Too many attempts. Please wait a minute and try again.',
  },
  validation: {
    enterName: 'Enter a name.',
    maxCharacters: (max: number) => `Use at most ${String(max)} characters.`,
    supportedCurrency: 'Choose a supported currency.',
    wholeAmount: 'Enter a whole amount, like 1250 or -300.',
    decimalAmount: (decimals: number) =>
      `Enter an amount with up to ${String(decimals)} decimals, like 1250.50 or -300.`,
  },
}

const tr: Translation<typeof en> = {
  cancel: 'Vazgeç',
  tryAgain: 'Tekrar dene',
  saving: 'Kaydediliyor…',
  saveChanges: 'Değişiklikleri kaydet',
  deleting: 'Siliniyor…',
  delete: 'Sil',
  edit: 'Düzenle',
  close: 'Kapat',
  total: 'Toplam',
  errors: {
    generic: 'Bir şeyler ters gitti. Lütfen tekrar dene.',
    network: 'Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.',
    rateLimited: 'Çok fazla deneme yapıldı. Bir dakika bekleyip tekrar dene.',
  },
  validation: {
    enterName: 'Bir ad gir.',
    maxCharacters: (max) => `En fazla ${String(max)} karakter kullan.`,
    supportedCurrency: 'Desteklenen bir para birimi seç.',
    wholeAmount: 'Küsuratsız bir tutar gir, örneğin 1250 veya -300.',
    decimalAmount: (decimals) =>
      `En fazla ${String(decimals)} ondalık basamaklı bir tutar gir, örneğin 1250,50 veya -300.`,
  },
}

export const commonMessages = { en, tr }
