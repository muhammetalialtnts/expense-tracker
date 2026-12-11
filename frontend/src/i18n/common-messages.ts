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
  pickDate: 'Pick a date',
  andMore: (count: number) => `and ${String(count)} more`,
  name: 'Name',
  type: 'Type',
  currency: 'Currency',
  undo: 'Undo',
  archived: 'Archived',
  searchCurrencies: 'Search currencies…',
  noCurrency: 'No currency found.',
  actionsFor: (name: string) => `Actions for ${name}`,
  savedToast: (name: string) => `${name} saved.`,
  addedToast: (name: string) => `${name} added.`,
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
    positiveWhole: (example: string) => `Enter an amount above zero, like ${example}.`,
    positiveDecimal: (decimals: number, example: string) =>
      `Enter an amount above zero with up to ${String(decimals)} decimals, like ${example}.`,
    chooseAccount: 'Choose an account.',
    chooseCategory: 'Choose a category.',
    chooseDate: 'Choose a date.',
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
  pickDate: 'Tarih seç',
  andMore: (count) => `ve ${String(count)} tane daha`,
  name: 'Ad',
  type: 'Tür',
  currency: 'Para birimi',
  undo: 'Geri al',
  archived: 'Arşivlendi',
  searchCurrencies: 'Para birimi ara…',
  noCurrency: 'Para birimi bulunamadı.',
  actionsFor: (name) => `${name} için işlemler`,
  savedToast: (name) => `${name} kaydedildi.`,
  addedToast: (name) => `${name} eklendi.`,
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
    positiveWhole: (example) => `Sıfırdan büyük bir tutar gir, örneğin ${example}.`,
    positiveDecimal: (decimals, example) =>
      `En fazla ${String(decimals)} ondalık basamaklı, sıfırdan büyük bir tutar gir, örneğin ${example.replace('.', ',')}.`,
    chooseAccount: 'Bir hesap seç.',
    chooseCategory: 'Bir kategori seç.',
    chooseDate: 'Bir tarih seç.',
  },
}

export const commonMessages = { en, tr }
