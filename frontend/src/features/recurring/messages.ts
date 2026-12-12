import type { Translation } from '@/i18n/types'

const en = {
  title: 'Recurring payments',
  description: 'Rent, subscriptions, salary and other repeats.',
  newPayment: 'New recurring payment',
  allPayments: 'All payments',
  listLabel: 'Recurring payments',
  allPaymentsHint: 'Soonest due first; ended payments last.',
  loading: 'Loading recurring payments',
  loadFailed: 'Could not load your recurring payments.',
  unknown: 'Unknown',
  pausedToast: (name: string) => `${name} paused.`,
  resumedToast: (name: string) => `${name} resumed.`,
  deletedToast: (name: string) => `${name} deleted.`,
  paidToast: (name: string) => `${name} marked as paid.`,
  savedToast: 'Recurring payment saved.',
  addedToast: 'Recurring payment added.',
  empty: {
    title: 'No recurring payments yet',
    description: 'Add rent, subscriptions or your salary to see what’s coming up.',
    needsAccount: 'Add an account first; every recurring payment is paid from or into one.',
    addFirst: 'Add your first recurring payment',
    goToAccounts: 'Go to accounts',
  },
  types: { expense: 'Expense', income: 'Income' },
  frequencies: { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' },
  /** `("weekly", 2)` → "Every 2 weeks"; interval 1 → "Every week". */
  every: {
    daily: (interval: number) => (interval === 1 ? 'Every day' : `Every ${String(interval)} days`),
    weekly: (interval: number) =>
      interval === 1 ? 'Every week' : `Every ${String(interval)} weeks`,
    monthly: (interval: number) =>
      interval === 1 ? 'Every month' : `Every ${String(interval)} months`,
    yearly: (interval: number) =>
      interval === 1 ? 'Every year' : `Every ${String(interval)} years`,
  },
  /** Under the date field. `every` is "Every month", "Every 2 weeks", … */
  schedule: {
    daily: (every: string) => `${every}.`,
    weekly: (every: string, weekday: string) => `${every}, on ${weekday}.`,
    monthly: (every: string, day: number) => `${every}, on day ${String(day)}.`,
    yearly: (every: string, yearDay: string) => `${every}, on ${yearDay}.`,
    shortMonths: 'In shorter months, on the last day.',
    first: (date: string) => `First payment: ${date}.`,
    past: 'Payments before today are not added.',
  },
  statuses: { active: 'Active', paused: 'Paused', ended: 'Ended' },
  row: {
    autoPost: 'Auto-post',
    autoPostHint: 'Posted automatically on each due date',
    next: (date: string) => `Next payment: ${date}`,
    noMoreDueDates: 'No more due dates',
    markAsPaid: 'Mark as paid',
    undoLast: 'Undo last payment',
    pause: 'Pause',
    resume: 'Resume',
  },
  upcoming: {
    title: (days: number) => `Next ${String(days)} days`,
    range: (from: string, to: string) => `${from} – ${to}, plus anything overdue.`,
    description: 'What’s due soon, plus anything overdue.',
    loading: 'Loading upcoming payments',
    loadFailed: 'Could not load upcoming payments.',
    nothingDue: 'Nothing is due in this period.',
    overdue: 'Overdue',
    markAsPaidLabel: (name: string) => `Mark ${name} as paid`,
    listLabel: 'Upcoming payments',
    totals: 'Totals',
    totalIn: (currency: string) => `Total in ${currency}`,
    out: (amount: string) => `Out ${amount}`,
    in: (amount: string) => `In ${amount}`,
  },
  pay: {
    title: (name: string) => `Mark ${name} as paid`,
    dueDescription: (date: string) =>
      `Records the payment due ${date} as a transaction, then moves on to the next due date.`,
    description: 'Records the payment as a transaction.',
    paidOn: 'Paid on',
    submit: 'Mark as paid',
  },
  undo: {
    title: (name: string) => `Undo the last ${name} payment?`,
    description: (amount: string, paidOn: string, dueDate: string) =>
      `Deletes the ${amount} transaction of ${paidOn} and makes the payment due ${dueDate} unpaid again.`,
    autoPostNote:
      'If that date is today or earlier, automatic posting is turned off so it isn’t added again.',
    submit: 'Undo payment',
    submitting: 'Undoing…',
    toast: (name: string) => `${name} payment undone.`,
    dueAgain: (date: string) => `Due again: ${date}.`,
    autoPostOff: 'Automatic posting was turned off.',
  },
  remove: {
    title: (name: string) => `Delete ${name}?`,
    description:
      'It stops repeating and won’t be posted again. Transactions it already recorded are kept, so your history and balances don’t change. This can’t be undone.',
  },
  form: {
    editTitle: 'Edit recurring payment',
    newTitle: 'New recurring payment',
    editDescription: {
      expense: 'This is a recurring expense; the type can’t be changed.',
      income: 'This is a recurring income; the type can’t be changed.',
    },
    newDescription: 'Rent, subscriptions, salary: anything that repeats on a schedule.',
    frequency: 'Frequency',
    interval: {
      daily: 'Every how many days?',
      weekly: 'Every how many weeks?',
      monthly: 'Every how many months?',
      yearly: 'Every how many years?',
    },
    /** `once` is what 1 means, e.g. "Every month". */
    intervalHint: (once: string, max: number) => `1 = ${once}. At most ${String(max)}.`,
    intervalError: (min: number, max: number) =>
      `Enter a whole number from ${String(min)} to ${String(max)}.`,
    startDate: 'First payment date',
    hasEndDate: 'Ends on a date',
    hasEndDateHint: 'Leave off to repeat until you delete or pause it.',
    endDate: 'End date',
    endBeforeStart: 'Choose a date on or after the first payment date.',
    autoPost: 'Post automatically',
    autoPostHint: 'Record the transaction on each due date without asking.',
    submit: 'Add recurring payment',
  },
  errors: {
    notActive:
      'This payment is no longer active, so it can’t be paid or paused. The list has been refreshed.',
    notPaused:
      'This payment isn’t paused any more, so it can’t be resumed. The list has been refreshed.',
    alreadyPosted:
      'This due date has already been paid, perhaps automatically. The list has been refreshed.',
    notLast:
      'This is no longer the latest payment, so it can’t be undone. The list has been refreshed.',
  },
}

const tr: Translation<typeof en> = {
  title: 'Düzenli ödemeler',
  description: 'Kira, abonelikler, maaş ve tekrarlayan diğer ödemeler.',
  newPayment: 'Yeni düzenli ödeme',
  allPayments: 'Tüm ödemeler',
  listLabel: 'Düzenli ödemeler',
  allPaymentsHint: 'En yakın tarihli olan önce; biten ödemeler en sonda.',
  loading: 'Düzenli ödemeler yükleniyor',
  loadFailed: 'Düzenli ödemelerin yüklenemedi.',
  unknown: 'Bilinmiyor',
  pausedToast: (name) => `${name} duraklatıldı.`,
  resumedToast: (name) => `${name} devam ettirildi.`,
  deletedToast: (name) => `${name} silindi.`,
  paidToast: (name) => `${name} ödendi olarak işaretlendi.`,
  savedToast: 'Düzenli ödeme kaydedildi.',
  addedToast: 'Düzenli ödeme eklendi.',
  empty: {
    title: 'Henüz düzenli ödeme yok',
    description: 'Yaklaşan ödemeleri görmek için kira, abonelik veya maaşını ekle.',
    needsAccount:
      'Önce bir hesap ekle; her düzenli ödeme bir hesaptan yapılır ya da bir hesaba gelir.',
    addFirst: 'İlk düzenli ödemeni ekle',
    goToAccounts: 'Hesaplara git',
  },
  types: { expense: 'Gider', income: 'Gelir' },
  frequencies: { daily: 'Günlük', weekly: 'Haftalık', monthly: 'Aylık', yearly: 'Yıllık' },
  every: {
    daily: (interval) => (interval === 1 ? 'Her gün' : `${String(interval)} günde bir`),
    weekly: (interval) => (interval === 1 ? 'Her hafta' : `${String(interval)} haftada bir`),
    monthly: (interval) => (interval === 1 ? 'Her ay' : `${String(interval)} ayda bir`),
    yearly: (interval) => (interval === 1 ? 'Her yıl' : `${String(interval)} yılda bir`),
  },
  schedule: {
    daily: (every) => `${every} ödenir.`,
    weekly: (every, weekday) => `${every}, ${weekday} günü ödenir.`,
    monthly: (every, day) => `${every}, ayın ${String(day)}. günü ödenir.`,
    yearly: (every, yearDay) => `${every}, ${yearDay} günü ödenir.`,
    shortMonths: 'Daha kısa aylarda son gün ödenir.',
    first: (date) => `İlk ödeme: ${date}.`,
    past: 'Bugünden önceki ödemeler eklenmez.',
  },
  statuses: { active: 'Etkin', paused: 'Duraklatıldı', ended: 'Bitti' },
  row: {
    autoPost: 'Otomatik',
    autoPostHint: 'Her ödeme tarihinde otomatik kaydedilir',
    next: (date) => `Sonraki ödeme: ${date}`,
    noMoreDueDates: 'Başka ödeme tarihi yok',
    markAsPaid: 'Ödendi olarak işaretle',
    undoLast: 'Son ödemeyi geri al',
    pause: 'Duraklat',
    resume: 'Devam ettir',
  },
  upcoming: {
    title: (days) => `Önümüzdeki ${String(days)} gün`,
    range: (from, to) => `${from} – ${to} ve gecikmiş olanlar.`,
    description: 'Yakında ödenecekler ve gecikmiş olanlar.',
    loading: 'Yaklaşan ödemeler yükleniyor',
    loadFailed: 'Yaklaşan ödemeler yüklenemedi.',
    nothingDue: 'Bu dönemde ödenecek bir şey yok.',
    overdue: 'Gecikti',
    markAsPaidLabel: (name) => `${name} ödendi olarak işaretle`,
    listLabel: 'Yaklaşan ödemeler',
    totals: 'Toplamlar',
    totalIn: (currency) => `${currency} toplamı`,
    out: (amount) => `Çıkan ${amount}`,
    in: (amount) => `Gelen ${amount}`,
  },
  pay: {
    title: (name) => `${name} ödendi olarak işaretle`,
    dueDescription: (date) =>
      `${date} tarihli ödemeyi işlem olarak kaydeder, ardından bir sonraki ödeme tarihine geçer.`,
    description: 'Ödemeyi işlem olarak kaydeder.',
    paidOn: 'Ödeme tarihi',
    submit: 'Ödendi olarak işaretle',
  },
  undo: {
    title: (name) => `Son ${name} ödemesi geri alınsın mı?`,
    description: (amount, paidOn, dueDate) =>
      `${paidOn} tarihli ${amount} tutarındaki işlem silinir ve ${dueDate} tarihli ödeme yeniden ödenmedi sayılır.`,
    autoPostNote:
      'O tarih bugünse ya da geçmişse, yeniden eklenmemesi için otomatik kayıt kapatılır.',
    submit: 'Ödemeyi geri al',
    submitting: 'Geri alınıyor…',
    toast: (name) => `${name} ödemesi geri alındı.`,
    dueAgain: (date) => `Yeniden ödenecek: ${date}.`,
    autoPostOff: 'Otomatik kayıt kapatıldı.',
  },
  remove: {
    title: (name) => `${name} silinsin mi?`,
    description:
      'Tekrarlanması durur ve bir daha kaydedilmez. Daha önce kaydettiği işlemler kalır; geçmişin ve bakiyelerin değişmez. Bu işlem geri alınamaz.',
  },
  form: {
    editTitle: 'Düzenli ödemeyi düzenle',
    newTitle: 'Yeni düzenli ödeme',
    editDescription: {
      expense: 'Bu düzenli bir gider; türü değiştirilemez.',
      income: 'Bu düzenli bir gelir; türü değiştirilemez.',
    },
    newDescription: 'Kira, abonelik, maaş: belirli aralıklarla tekrarlanan her şey.',
    frequency: 'Sıklık',
    interval: {
      daily: 'Kaç günde bir?',
      weekly: 'Kaç haftada bir?',
      monthly: 'Kaç ayda bir?',
      yearly: 'Kaç yılda bir?',
    },
    intervalHint: (once, max) => `1 = ${once}. En fazla ${String(max)}.`,
    intervalError: (min, max) => `${String(min)} ile ${String(max)} arasında bir tam sayı gir.`,
    startDate: 'İlk ödeme tarihi',
    hasEndDate: 'Bir tarihte bitsin',
    hasEndDateHint: 'Silene ya da duraklatana kadar tekrarlaması için kapalı bırak.',
    endDate: 'Bitiş tarihi',
    endBeforeStart: 'İlk ödeme tarihinde ya da sonrasında bir tarih seç.',
    autoPost: 'Otomatik kaydet',
    autoPostHint: 'Her ödeme tarihinde işlemi sormadan kaydet.',
    submit: 'Düzenli ödeme ekle',
  },
  errors: {
    notActive:
      'Bu ödeme artık etkin değil, bu yüzden ödenemez ya da duraklatılamaz. Liste yenilendi.',
    notPaused: 'Bu ödeme artık duraklatılmış değil, bu yüzden devam ettirilemez. Liste yenilendi.',
    alreadyPosted: 'Bu tarihteki ödeme zaten kaydedilmiş, belki otomatik olarak. Liste yenilendi.',
    notLast: 'Bu artık son ödeme değil, bu yüzden geri alınamaz. Liste yenilendi.',
  },
}

export const recurringMessages = { en, tr }
