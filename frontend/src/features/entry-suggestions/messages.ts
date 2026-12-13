import type { Translation } from '@/i18n/types'

const en = {
  receipt: {
    button: 'Fill in from receipt',
    busy: 'Reading the receipt…',
    fileInputLabel: 'Choose a receipt to read',
    hint: 'Pick a photo or PDF. AI fills in what it can read, and you check it before saving.',
    willAttach: (name: string) => `${name} will be attached when you save.`,
    checkValues: 'Filled in from the receipt. Please check every value before you save.',
    nothingRead: 'Nothing could be read from this receipt. You can fill in the form by hand.',
    currencyDiffers: (receiptCurrency: string, accountCurrency: string) =>
      `The receipt is in ${receiptCurrency}, but this account uses ${accountCurrency}, so the amount was not filled in. Choose an account in ${receiptCurrency} or type the amount yourself.`,
  },
  errors: {
    notAReceipt: 'This does not look like a receipt. Try a clearer photo or another file.',
  },
}

const tr: Translation<typeof en> = {
  receipt: {
    button: 'Fişten doldur',
    busy: 'Fiş okunuyor…',
    fileInputLabel: 'Okunacak fişi seç',
    hint: 'Bir fotoğraf ya da PDF seç. Yapay zekâ okuyabildiklerini doldurur, sen kaydetmeden önce kontrol edersin.',
    willAttach: (name) => `${name} kaydedince işleme eklenecek.`,
    checkValues: 'Fişten dolduruldu. Kaydetmeden önce her değeri kontrol et.',
    nothingRead: 'Bu fişten bir şey okunamadı. Formu elle doldurabilirsin.',
    currencyDiffers: (receiptCurrency, accountCurrency) =>
      `Fiş ${receiptCurrency} para biriminde, bu hesap ise ${accountCurrency} kullanıyor. Bu yüzden tutar doldurulmadı. ${receiptCurrency} hesabı seç ya da tutarı kendin yaz.`,
  },
  errors: {
    notAReceipt: 'Bu bir fişe benzemiyor. Daha net bir fotoğraf ya da başka bir dosya dene.',
  },
}

export const entrySuggestionsMessages = { en, tr }
