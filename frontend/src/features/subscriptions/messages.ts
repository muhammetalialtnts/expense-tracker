import type { Translation } from '@/i18n/types'

const en = {
  add: 'Add subscription',
  page: {
    title: 'Subscriptions',
    description: 'What you pay for your subscriptions, and when they renew.',
    loading: 'Loading subscriptions',
    loadFailed: 'Could not load your subscriptions.',
    byCategory: 'Monthly cost by category',
    byCategoryIn: (currency: string) => `Monthly cost by category in ${currency}`,
    allPaused: 'All your subscriptions are paused, so they cost nothing right now.',
    list: 'Most expensive first',
    listHint: 'Paused subscriptions are at the end and not in the totals.',
    /** Under a yearly price, e.g. "= TRY 374.92 a month". */
    perMonth: (amount: string) => `= ${amount} a month`,
    empty: {
      title: 'No subscriptions yet',
      description: 'Add Netflix, Spotify or any other to see what you pay each month.',
      needsAccount: 'Add an account first; every subscription is paid from one.',
      addFirst: 'Add your first subscription',
    },
  },
  costs: {
    monthly: 'Per month',
    monthlyHint: 'Yearly and other prices are converted to a month.',
    yearly: 'Per year',
    yearlyHint: 'If nothing changes.',
    active: 'Active subscriptions',
    activeHint: 'Paused ones are not counted.',
  },
  renewals: {
    title: 'Upcoming renewals',
    nextDays: (days: number) => `In the next ${String(days)} days.`,
    empty: (days: number) => `Nothing renews in the next ${String(days)} days.`,
    loading: 'Loading renewals',
    loadFailed: 'Could not load the renewals.',
    overdue: 'Overdue',
  },
  pick: {
    title: 'Add a subscription',
    description: 'Pick a service, or add one of your own.',
    loading: 'Loading services',
    loadFailed: 'Could not load the services.',
    custom: 'Another subscription',
    customHint: 'Gym, newspaper, an app: anything that isn’t listed.',
  },
  form: {
    title: (service: string) => `Add ${service}`,
    customTitle: 'Add another subscription',
    /** `category` is where its payments show up, e.g. "Music". */
    description: (category: string) => `Its payments go to the ${category} category.`,
    customDescription: 'Enter what you pay and when.',
    back: 'Other services',
    plan: 'Plan',
    category: 'Category',
    /** A plan in the list: "Standard · TRY 389.99". */
    planWithPrice: (plan: string, price: string) => `${plan} · ${price}`,
    priceCheckedOn: (date: string) => `Price on ${date}. Change it if you pay a different amount.`,
    priceUnknown: 'We couldn’t confirm this plan’s price. Enter what you pay.',
    /** The plan's price is in another currency than the chosen account. */
    otherCurrency: (price: string) =>
      `The plan costs ${price}. Enter what is charged to this account.`,
    startDate: 'Payment date',
    autoPostHint: 'Record the payment on each due date without asking.',
    submit: 'Add subscription',
  },
}

const tr: Translation<typeof en> = {
  add: 'Abonelik ekle',
  page: {
    title: 'Abonelikler',
    description: 'Aboneliklerine ne kadar ödüyorsun ve ne zaman yenileniyorlar?',
    loading: 'Abonelikler yükleniyor',
    loadFailed: 'Aboneliklerin yüklenemedi.',
    byCategory: 'Kategoriye göre aylık tutar',
    byCategoryIn: (currency) => `Kategoriye göre aylık tutar (${currency})`,
    allPaused: 'Bütün aboneliklerin duraklatılmış, şu anda bir şey ödemiyorsun.',
    list: 'En pahalıdan ucuza',
    listHint: 'Duraklatılanlar en sonda durur ve toplamlara girmez.',
    perMonth: (amount) => `= ayda ${amount}`,
    empty: {
      title: 'Henüz abonelik yok',
      description: 'Her ay ne ödediğini görmek için Netflix, Spotify gibi bir abonelik ekle.',
      needsAccount: 'Önce bir hesap ekle; her abonelik bir hesaptan ödenir.',
      addFirst: 'İlk aboneliğini ekle',
    },
  },
  costs: {
    monthly: 'Aylık toplam',
    monthlyHint: 'Yıllık ve diğer fiyatlar aylığa çevrilir.',
    yearly: 'Yıllık toplam',
    yearlyHint: 'Bir şey değişmezse.',
    active: 'Etkin abonelik',
    activeHint: 'Duraklatılanlar sayılmaz.',
  },
  renewals: {
    title: 'Yaklaşan yenilemeler',
    nextDays: (days) => `Önümüzdeki ${String(days)} gün içinde.`,
    empty: (days) => `Önümüzdeki ${String(days)} gün içinde yenilenen abonelik yok.`,
    loading: 'Yenilemeler yükleniyor',
    loadFailed: 'Yenilemeler yüklenemedi.',
    overdue: 'Gecikmiş',
  },
  pick: {
    title: 'Abonelik ekle',
    description: 'Bir hizmet seç ya da kendin ekle.',
    loading: 'Hizmetler yükleniyor',
    loadFailed: 'Hizmetler yüklenemedi.',
    custom: 'Başka bir abonelik',
    customHint: 'Spor salonu, gazete, uygulama: listede olmayan her şey.',
  },
  form: {
    title: (service) => `${service} ekle`,
    customTitle: 'Başka bir abonelik ekle',
    description: (category) => `Ödemeleri “${category}” kategorisinde görünür.`,
    customDescription: 'Ne kadar ve ne zaman ödediğini gir.',
    back: 'Diğer hizmetler',
    plan: 'Paket',
    category: 'Kategori',
    planWithPrice: (plan, price) => `${plan} · ${price}`,
    priceCheckedOn: (date) => `${date} tarihli fiyat. Farklı ödüyorsan değiştir.`,
    priceUnknown: 'Bu paketin fiyatını doğrulayamadık. Ödediğin tutarı gir.',
    otherCurrency: (price) => `Paketin fiyatı ${price}. Bu hesaptan çekilen tutarı gir.`,
    startDate: 'Ödeme tarihi',
    autoPostHint: 'Her ödeme tarihinde ödemeyi sormadan kaydet.',
    submit: 'Aboneliği ekle',
  },
}

export const subscriptionsMessages = { en, tr }
