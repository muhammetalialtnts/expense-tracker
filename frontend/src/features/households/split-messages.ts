import type { Translation } from '@/i18n/types'

const en = {
  title: 'Split with a household',
  switchLabel: 'Split this expense',
  switchHint: 'You paid, so the others owe you their shares.',
  loadingSplit: 'Loading how this is split',
  loadSplitFailed:
    'Could not load how this transaction is split. Saving will not change the split.',
  loadHouseholdsFailed: 'Could not load your households.',
  retry: 'Try again',
  household: 'Household',
  chooseHousehold: 'Choose a household',
  description: 'What the others see',
  descriptionHint:
    'Members see only this text, the amount, the date and the shares. They don’t see the payee, category, note, tags or receipts.',
  mode: 'How to split',
  equal: 'Equally',
  exact: 'Exact amounts',
  people: 'Who shares it',
  you: 'You',
  hasLeft: 'Left',
  share: (name: string) => `Share of ${name}`,
  amountFor: (name: string, currency: string) => `${name}, amount in ${currency}`,
  enterAmount: 'Enter the amount above to see the shares.',
  leftToShare: (amount: string) => `Left to share: ${amount}`,
  allShared: 'Everything is shared out.',
  tooMuch: (amount: string) => `${amount} too much`,
  problems: {
    no_household: 'Choose a household.',
    no_description: 'Write what the others will see.',
    no_people: 'Choose at least one person.',
    no_amount: 'Enter the amount of the expense first.',
    bad_share: 'Check the amounts: each one must be a number, zero or more.',
    shares_do_not_add_up: 'The shares must add up to the amount of the expense.',
  },
  removedToast: 'The split was removed.',
  failures: {
    createdNotSplit: (reason: string) =>
      `The transaction was added, but it could not be split: ${reason} It is not split yet. Fix the problem and save again, or close this window.`,
    updatedNotSplit: (reason: string) =>
      `Your changes were saved, but the split was not: ${reason} Fix the problem and save again.`,
    removedNotUpdated: (reason: string) =>
      `The old split was removed, but your changes were not saved: ${reason} Save again to split it once more.`,
    removeFailed: (reason: string) =>
      `The split could not be removed: ${reason} Nothing was changed.`,
    removedThenSplitFailed: (reason: string) =>
      `Your changes were saved and the old split was removed, but the new split was not saved: ${reason} Save again to split it.`,
  },
  errors: {
    INVALID_SPLIT: 'The split can’t be saved. Check the people and the amounts.',
    SPLIT_AMOUNT_MISMATCH:
      'This expense is split with fixed amounts that no longer add up to the new total. Turn the split off, save, then split it again.',
    SPLIT_CURRENCY_MISMATCH:
      'A split expense can’t change currency. Turn the split off and save first, then change the account and split it again.',
    SPLIT_IN_OTHER_HOUSEHOLD:
      'This expense is already split with another household. Remove that split first.',
  },
  deleteNote:
    'This expense is split with your household, so it will also disappear from the household and the balances will change.',
}

const tr: Translation<typeof en> = {
  title: 'Bir evle paylaş',
  switchLabel: 'Bu harcamayı paylaş',
  switchHint: 'Parayı sen ödedin, o yüzden diğerleri sana paylarını borçlanır.',
  loadingSplit: 'Paylaşım yükleniyor',
  loadSplitFailed: 'Bu işlemin nasıl paylaşıldığı yüklenemedi. Kaydedersen paylaşıma dokunulmaz.',
  loadHouseholdsFailed: 'Evlerin yüklenemedi.',
  retry: 'Tekrar dene',
  household: 'Ev',
  chooseHousehold: 'Bir ev seç',
  description: 'Diğerlerinin göreceği açıklama',
  descriptionHint:
    'Üyeler yalnızca bu yazıyı, tutarı, tarihi ve payları görür. Alıcıyı, kategoriyi, notu, etiketleri ve fişleri görmez.',
  mode: 'Nasıl bölünsün',
  equal: 'Eşit',
  exact: 'Tam tutarlar',
  people: 'Kimler paylaşıyor',
  you: 'Sen',
  hasLeft: 'Ayrıldı',
  share: (name) => `Pay: ${name}`,
  amountFor: (name, currency) => `${name}, tutar (${currency})`,
  enterAmount: 'Payları görmek için yukarıya tutarı yaz.',
  leftToShare: (amount) => `Paylaşılacak kalan: ${amount}`,
  allShared: 'Hepsi paylaşıldı.',
  tooMuch: (amount) => `${amount} fazla`,
  problems: {
    no_household: 'Bir ev seç.',
    no_description: 'Diğerlerinin göreceği açıklamayı yaz.',
    no_people: 'En az bir kişi seç.',
    no_amount: 'Önce harcamanın tutarını yaz.',
    bad_share: 'Tutarları kontrol et: her biri sıfır ya da daha büyük bir sayı olmalı.',
    shares_do_not_add_up: 'Paylar harcamanın tutarına tam olarak eşit olmalı.',
  },
  removedToast: 'Paylaşım kaldırıldı.',
  failures: {
    createdNotSplit: (reason) =>
      `İşlem eklendi ama paylaşılamadı: ${reason} Henüz paylaşılmış değil. Sorunu düzeltip tekrar kaydet ya da bu pencereyi kapat.`,
    updatedNotSplit: (reason) =>
      `Değişikliklerin kaydedildi ama paylaşım kaydedilemedi: ${reason} Sorunu düzeltip tekrar kaydet.`,
    removedNotUpdated: (reason) =>
      `Eski paylaşım kaldırıldı ama değişikliklerin kaydedilemedi: ${reason} Tekrar paylaşmak için yeniden kaydet.`,
    removeFailed: (reason) => `Paylaşım kaldırılamadı: ${reason} Hiçbir şey değişmedi.`,
    removedThenSplitFailed: (reason) =>
      `Değişikliklerin kaydedildi ve eski paylaşım kaldırıldı ama yeni paylaşım kaydedilemedi: ${reason} Paylaşmak için yeniden kaydet.`,
  },
  errors: {
    INVALID_SPLIT: 'Paylaşım kaydedilemedi. Kişileri ve tutarları kontrol et.',
    SPLIT_AMOUNT_MISMATCH:
      'Bu harcama sabit tutarlarla paylaşılmış ve yeni toplamla uyuşmuyor. Paylaşımı kapat, kaydet, sonra yeniden paylaş.',
    SPLIT_CURRENCY_MISMATCH:
      'Paylaşılan bir harcamanın para birimi değişemez. Önce paylaşımı kapatıp kaydet, sonra hesabı değiştir ve yeniden paylaş.',
    SPLIT_IN_OTHER_HOUSEHOLD:
      'Bu harcama zaten başka bir evle paylaşılıyor. Önce o paylaşımı kaldır.',
  },
  deleteNote: 'Bu harcama evinle paylaşılıyor, o yüzden evden de silinir ve bakiyeler değişir.',
}

export const splitMessages = { en, tr }
