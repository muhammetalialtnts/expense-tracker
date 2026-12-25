import type { Translation } from '@/i18n/types'

const en = {
  title: 'Notifications',
  bell: (unread: number) =>
    unread === 0 ? 'Notifications' : `Notifications, ${String(unread)} unread`,
  markAllRead: 'Mark all as read',
  markAllFailed: 'Could not mark them as read. Please try again.',
  unread: 'Unread',
  loading: 'Loading notifications',
  loadFailed: 'Could not load your notifications.',
  empty: 'No notifications yet. Budget limits, due payments and household news will show up here.',
  showOlder: 'Show older',
  titles: {
    budget_almost_used: (category: string) => `Budget almost used: ${category}`,
    budget_limit_reached: (category: string) => `Budget limit reached: ${category}`,
    budget_exceeded: (category: string) => `Budget exceeded: ${category}`,
    payment_due: (name: string) => `Payment due: ${name}`,
    payment_posted: (name: string) => `Payment added: ${name}`,
    subscription_summary: (month: string) => `Your subscriptions in ${month}`,
    subscription_renewal: (name: string) => `Renews soon: ${name}`,
    price_changed: (name: string) => `Check the price: ${name}`,
    household_payment_received: (person: string, amount: string) => `${person} paid you ${amount}`,
    household_payment_sent: (person: string, amount: string) =>
      `${person} says you paid them ${amount}`,
    household_expense_shared: (person: string, description: string) =>
      `${person} split an expense with you: ${description}`,
    household_member_joined: (person: string) => `${person} joined your household`,
    product_price_dropped: (name: string) => `Cheaper now: ${name}`,
  },
  bodies: {
    budget_almost_used: (spent: string, limit: string, month: string) =>
      `You have spent ${spent} of your ${limit} limit for ${month}.`,
    budget_limit_reached: (limit: string, month: string) =>
      `You have spent exactly your ${limit} limit for ${month}.`,
    budget_exceeded: (spent: string, limit: string, month: string, over: string) =>
      `You have spent ${spent} in ${month}. That is ${over} over your ${limit} limit.`,
    payment_due: (amount: string, date: string) =>
      `${amount} is due on ${date}. Once it is done, mark it as paid.`,
    payment_posted: (amount: string, date: string) =>
      `The ${amount} payment due on ${date} was added to your transactions automatically.`,
    subscription_summary: (amount: string, month: string) =>
      `You spent ${amount} on subscriptions in ${month}.`,
    subscription_renewal: (name: string, amount: string, date: string) =>
      `${name} renews on ${date} and costs ${amount}.`,
    price_changed: (current: string, price: string) =>
      `The listed price is ${price}, but you pay ${current}. Payments you already made stay as they are.`,
    household_payment_received: (date: string) =>
      `The payment is dated ${date}. Add it to one of your accounts to update your balance.`,
    household_payment_sent: (date: string) =>
      `The payment is dated ${date}. If it is right, add it to the account you paid from.`,
    household_expense_shared: (share: string, total: string, date: string) =>
      `Your share is ${share} of ${total}, dated ${date}.`,
    household_member_joined: (household: string) =>
      `You can now split expenses with them in ${household}.`,
    product_price_dropped: (price: string, before: string) =>
      `The price went down from ${before} to ${price}. Shops can change it at any time.`,
  },
  links: {
    budget: 'Go to the budget',
    recurring: 'Go to recurring payments',
    subscriptions: 'Go to subscriptions',
    household: 'Go to the household',
    products: 'Go to product prices',
  },
  price: {
    update: (price: string) => `Update to ${price}`,
    updatedToast: (price: string) => `The amount is now ${price} for payments from now on.`,
    alreadyUpdated: (price: string) => `Since then you have changed the amount to ${price}.`,
  },
  page: {
    loading: 'Loading the notification',
    loadFailed: 'Could not load this notification.',
    goneTitle: 'Notification not found',
    goneDescription: 'It may have been deleted.',
    delete: 'Delete notification',
    deletedToast: 'Notification deleted.',
  },
  confirm: {
    title: 'Are you sure?',
    description: 'This notification will be deleted. This can’t be undone.',
  },
}

const tr: Translation<typeof en> = {
  title: 'Bildirimler',
  bell: (unread) => (unread === 0 ? 'Bildirimler' : `Bildirimler, ${String(unread)} okunmamış`),
  markAllRead: 'Tümünü okundu işaretle',
  markAllFailed: 'Okundu olarak işaretlenemedi. Lütfen tekrar dene.',
  unread: 'Okunmadı',
  loading: 'Bildirimler yükleniyor',
  loadFailed: 'Bildirimlerin yüklenemedi.',
  empty:
    'Henüz bildirim yok. Bütçe sınırların, günü gelen ödemeler ve evle ilgili haberler burada görünecek.',
  showOlder: 'Daha eskileri göster',
  titles: {
    budget_almost_used: (category) => `Bütçe dolmak üzere: ${category}`,
    budget_limit_reached: (category) => `Bütçe sınırındasın: ${category}`,
    budget_exceeded: (category) => `Bütçe aşıldı: ${category}`,
    payment_due: (name) => `Ödeme günü geldi: ${name}`,
    payment_posted: (name) => `Ödeme kaydedildi: ${name}`,
    subscription_summary: (month) => `Abonelik özetin: ${month}`,
    subscription_renewal: (name) => `Abonelik yenileniyor: ${name}`,
    price_changed: (name) => `Fiyatı kontrol et: ${name}`,
    household_payment_received: (person, amount) => `${person} sana ödeme yaptı: ${amount}`,
    household_payment_sent: (person, amount) => `${person}, ödeme yaptığını kaydetti: ${amount}`,
    household_expense_shared: (person, description) =>
      `${person} seninle bir masrafı böldü: ${description}`,
    household_member_joined: (person) => `${person} evine katıldı`,
    product_price_dropped: (name) => `Fiyatı düştü: ${name}`,
  },
  bodies: {
    budget_almost_used: (spent, limit, month) =>
      `${month} için belirlediğin sınır ${limit}. Şu ana kadar ${spent} harcadın.`,
    budget_limit_reached: (limit, month) =>
      `${month} için belirlediğin ${limit} sınırına tam olarak ulaştın.`,
    budget_exceeded: (spent, limit, month, over) =>
      `${month} için belirlediğin sınır ${limit}, harcaman ${spent}. Sınırı ${over} aştın.`,
    payment_due: (amount, date) =>
      `Tutar: ${amount}, tarih: ${date}. Ödeme yapıldıysa ödendi olarak işaretle.`,
    payment_posted: (amount, date) =>
      `${date} tarihli ${amount} tutarındaki ödeme işlemlerine otomatik olarak eklendi.`,
    subscription_summary: (amount, month) =>
      `${month} döneminde aboneliklere toplam ${amount} harcadın.`,
    subscription_renewal: (name, amount, date) =>
      `Abonelik: ${name}. Yenilenme tarihi: ${date}. Tutar: ${amount}.`,
    price_changed: (current, price) =>
      `Listelenen fiyat ${price}, sen ise ${current} ödüyorsun. Daha önce yaptığın ödemeler olduğu gibi kalır.`,
    household_payment_received: (date) =>
      `Ödeme tarihi: ${date}. Bakiyenin güncellenmesi için ödemeyi hesabına ekle.`,
    household_payment_sent: (date) =>
      `Ödeme tarihi: ${date}. Doğruysa parayı çıkardığın hesaba ekle.`,
    household_expense_shared: (share, total, date) =>
      `Payın: ${share}, toplam: ${total}, tarih: ${date}.`,
    household_member_joined: (household) =>
      `Artık masraflarınızı bölebilirsiniz. Ev: ${household}.`,
    product_price_dropped: (price, before) =>
      `Eski fiyat ${before}, yeni fiyat ${price}. Mağaza fiyatı her an değiştirebilir.`,
  },
  links: {
    budget: 'Bütçeye git',
    recurring: 'Düzenli ödemelere git',
    subscriptions: 'Aboneliklere git',
    household: 'Eve git',
    products: 'Ürün fiyatlarına git',
  },
  price: {
    update: (price) => `${price} olarak güncelle`,
    updatedToast: (price) => `Tutar bundan sonraki ödemeler için ${price} oldu.`,
    alreadyUpdated: (price) => `Daha sonra tutarı ${price} olarak değiştirdin.`,
  },
  page: {
    loading: 'Bildirim yükleniyor',
    loadFailed: 'Bu bildirim yüklenemedi.',
    goneTitle: 'Bildirim bulunamadı',
    goneDescription: 'Silinmiş olabilir.',
    delete: 'Bildirimi sil',
    deletedToast: 'Bildirim silindi.',
  },
  confirm: {
    title: 'Emin misin?',
    description: 'Bu bildirim silinecek. Bu işlem geri alınamaz.',
  },
}

export const notificationsMessages = { en, tr }
