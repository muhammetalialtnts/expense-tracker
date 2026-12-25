import type { Translation } from './types'

const en = {
  appName: 'Hesapça',
  nav: {
    label: 'Main',
    dashboard: 'Dashboard',
    subscriptions: 'Subscriptions',
    transactions: 'Transactions',
    recurring: 'Recurring',
    budgets: 'Budgets',
    goals: 'Savings goals',
    products: 'Product prices',
    households: 'Household',
    accounts: 'Accounts',
    categories: 'Categories',
    reports: 'Reports',
    assistant: 'Assistant',
    settings: 'Settings',
  },
  navGroups: {
    spending: 'Spending',
    setup: 'Setup',
  },
  toggleNavigation: 'Toggle navigation',
  skipToContent: 'Skip to the page',
  theme: {
    title: 'Theme',
    current: (label: string) => `Theme: ${label}`,
    light: 'Light',
    dark: 'Dark',
    system: 'System',
  },
  userMenu: {
    label: 'User menu',
    settings: 'Settings',
    logOut: 'Log out',
  },
  apiStatus: {
    checking: 'Checking API…',
    online: 'API online',
    offline: 'API offline',
  },
  notFound: {
    title: 'Page not found',
    description: 'The page you are looking for does not exist.',
    backToDashboard: 'Back to dashboard',
  },
}

const tr: Translation<typeof en> = {
  appName: 'Hesapça',
  nav: {
    label: 'Ana menü',
    dashboard: 'Ana sayfa',
    subscriptions: 'Abonelikler',
    transactions: 'İşlemler',
    recurring: 'Düzenli ödemeler',
    budgets: 'Bütçeler',
    goals: 'Birikim hedefleri',
    products: 'Ürün fiyatları',
    households: 'Ev',
    accounts: 'Hesaplar',
    categories: 'Kategoriler',
    reports: 'Raporlar',
    assistant: 'Asistan',
    settings: 'Ayarlar',
  },
  navGroups: {
    spending: 'Harcamalar',
    setup: 'Düzen',
  },
  toggleNavigation: 'Menüyü aç/kapat',
  skipToContent: 'Sayfaya geç',
  theme: {
    title: 'Tema',
    current: (label) => `Tema: ${label}`,
    light: 'Açık',
    dark: 'Koyu',
    system: 'Sistem',
  },
  userMenu: {
    label: 'Kullanıcı menüsü',
    settings: 'Ayarlar',
    logOut: 'Çıkış yap',
  },
  apiStatus: {
    checking: 'Sunucu kontrol ediliyor…',
    online: 'Sunucu çevrimiçi',
    offline: 'Sunucuya ulaşılamıyor',
  },
  notFound: {
    title: 'Sayfa bulunamadı',
    description: 'Aradığın sayfa yok.',
    backToDashboard: 'Ana sayfaya dön',
  },
}

export const shellMessages = { en, tr }
