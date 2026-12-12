import type { Translation } from '@/i18n/types'

const en = {
  add: 'Add subscription',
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
