import type { Translation } from '@/i18n/types'

const en = {
  title: 'Settings',
  description: 'Profile, language, currency, time zone and password.',
  language: {
    title: 'Language',
    description: 'Used for every screen, and for dates and amounts. Saved in this browser.',
    label: 'Language',
  },
  profile: {
    title: 'Profile',
    signedInAs: (email: string) => `Signed in as ${email}.`,
    defaultCurrency: 'Default currency',
    defaultCurrencyHint: 'Used for new accounts and totals.',
    searchCurrencies: 'Search currencies…',
    noCurrency: 'No currency found.',
    timeZone: 'Time zone',
    timeZoneHint: 'Decides when your days and months start.',
    searchTimeZones: 'Search time zones…',
    noTimeZone: 'No time zone found.',
    chooseTimeZone: 'Choose a time zone.',
    saved: 'Profile saved.',
  },
  password: {
    title: 'Password',
    description: 'Changing it signs you out on every other device.',
    current: 'Current password',
    new: 'New password',
    currentIncorrect: 'Current password is incorrect.',
    submit: 'Change password',
    submitting: 'Changing…',
    changed: 'Password changed. Your other devices were signed out.',
  },
  deleteAccount: {
    title: 'Delete account',
    description: 'Permanently removes your account and all of its data. This cannot be undone.',
    confirmTitle: 'Delete your account?',
    confirmDescription:
      'This permanently deletes your account and all of its data. It cannot be undone. Households you are in keep your name and the expenses you shared, so everyone’s balances still add up.',
    passwordHint: 'Enter your password to confirm.',
    passwordIncorrect: 'Password is incorrect.',
    submit: 'Delete account',
    deleted: 'Your account has been deleted.',
  },
}

const tr: Translation<typeof en> = {
  title: 'Ayarlar',
  description: 'Profil, dil, para birimi, saat dilimi ve şifre.',
  language: {
    title: 'Dil',
    description: 'Tüm ekranlarda, tarihlerde ve tutarlarda kullanılır. Bu tarayıcıda saklanır.',
    label: 'Dil',
  },
  profile: {
    title: 'Profil',
    signedInAs: (email) => `${email} olarak giriş yapıldı.`,
    defaultCurrency: 'Varsayılan para birimi',
    defaultCurrencyHint: 'Yeni hesaplarda ve toplamlarda kullanılır.',
    searchCurrencies: 'Para birimi ara…',
    noCurrency: 'Para birimi bulunamadı.',
    timeZone: 'Saat dilimi',
    timeZoneHint: 'Günlerinin ve aylarının ne zaman başladığını belirler.',
    searchTimeZones: 'Saat dilimi ara…',
    noTimeZone: 'Saat dilimi bulunamadı.',
    chooseTimeZone: 'Bir saat dilimi seç.',
    saved: 'Profil kaydedildi.',
  },
  password: {
    title: 'Şifre',
    description: 'Şifreni değiştirmek diğer tüm cihazlardaki oturumlarını kapatır.',
    current: 'Mevcut şifre',
    new: 'Yeni şifre',
    currentIncorrect: 'Mevcut şifre yanlış.',
    submit: 'Şifreyi değiştir',
    submitting: 'Değiştiriliyor…',
    changed: 'Şifre değiştirildi. Diğer cihazlarındaki oturumlar kapatıldı.',
  },
  deleteAccount: {
    title: 'Hesabı sil',
    description: 'Hesabını ve tüm verilerini kalıcı olarak siler. Bu işlem geri alınamaz.',
    confirmTitle: 'Hesabın silinsin mi?',
    confirmDescription:
      'Hesabın ve tüm verilerin kalıcı olarak silinecek. Bu işlem geri alınamaz. Evlerde adın ve paylaştığın harcamalar kalır, böylece herkesin bakiyesi tutarlı olur.',
    passwordHint: 'Onaylamak için şifreni gir.',
    passwordIncorrect: 'Şifre yanlış.',
    submit: 'Hesabı sil',
    deleted: 'Hesabın silindi.',
  },
}

export const settingsMessages = { en, tr }
