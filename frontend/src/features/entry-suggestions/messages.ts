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
      `The amount is in ${receiptCurrency}, but this account uses ${accountCurrency}, so it was not filled in. Choose an account in ${receiptCurrency} or type the amount yourself.`,
  },
  quickEntry: {
    label: 'Add with a sentence',
    placeholder: 'For example: 450 groceries yesterday',
    button: 'Fill in',
    busy: 'Reading…',
    hint: 'Write what you spent or earned. AI fills in the form, and you check it before saving.',
    checkValues: 'Filled in from your sentence. Please check every value before you save.',
    nothingRead:
      'Nothing to fill in could be found. Try an amount and a few words, like “450 groceries yesterday”.',
  },
  errors: {
    notAReceipt: 'This does not look like a receipt. Try a clearer photo or another file.',
    notAnEntry: 'This is not an expense or income. For a transfer, use the Transfer tab.',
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
      `Tutar ${receiptCurrency} para biriminde, bu hesap ise ${accountCurrency} kullanıyor. Bu yüzden doldurulmadı. ${receiptCurrency} hesabı seç ya da tutarı kendin yaz.`,
  },
  quickEntry: {
    label: 'Cümleyle ekle',
    placeholder: 'Örneğin: 450 market dün',
    button: 'Doldur',
    busy: 'Okunuyor…',
    hint: 'Ne harcadığını ya da kazandığını yaz. Yapay zekâ formu doldurur, sen kaydetmeden önce kontrol edersin.',
    checkValues: 'Cümlenden dolduruldu. Kaydetmeden önce her değeri kontrol et.',
    nothingRead:
      'Doldurulacak bir şey bulunamadı. Bir tutar ve birkaç kelime yaz, örneğin “450 market dün”.',
  },
  errors: {
    notAReceipt: 'Bu bir fişe benzemiyor. Daha net bir fotoğraf ya da başka bir dosya dene.',
    notAnEntry: 'Bu bir gider ya da gelir değil. Transfer için Transfer sekmesini kullan.',
  },
}

export const entrySuggestionsMessages = { en, tr }
