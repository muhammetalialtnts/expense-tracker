import type { Translation } from '@/i18n/types'

import { joinMessages } from './join-messages'
import { splitMessages } from './split-messages'

const en = {
  title: 'Household',
  description: 'Share costs with people you live or travel with, and see who owes whom.',
  loading: 'Loading households',
  loadFailed: 'Could not load your households.',
  newHousehold: 'New household',
  listLabel: 'Households',
  members: (count: number) => (count === 1 ? '1 person' : `${String(count)} people`),
  empty: {
    title: 'No household yet',
    description:
      'A household is a small group, like a flat or a trip, that splits some costs. You pick which expenses to share, and it keeps track of who owes whom.',
    create: 'Create a household',
  },
  form: {
    createTitle: 'New household',
    createDescription: 'Give it a name your group will recognise.',
    renameTitle: 'Rename household',
    renameDescription: 'Everyone in the household sees the new name.',
    name: 'Name',
    nameExample: 'For example, Our flat',
    enterName: 'Enter a name.',
    create: 'Create household',
    createdToast: 'Household created.',
    renamedToast: 'Household renamed.',
  },
  page: {
    allHouseholds: 'All households',
    notFoundTitle: 'Household not found',
    notFound: 'This household does not exist, or you are not in it.',
    rename: 'Rename',
    privacy:
      'Members see only the expenses split with the household, never each other’s accounts or other transactions.',
  },
  balances: {
    title: 'Who owes whom',
    loading: 'Loading balances',
    loadFailed: 'Could not load the balances.',
    you: 'You',
    left: (name: string) => `${name} (left)`,
    someone: 'Someone',
    youOwe: (name: string, amount: string) => `You owe ${name} ${amount}`,
    owesYou: (name: string, amount: string) => `${name} owes you ${amount}`,
    between: (from: string, to: string, amount: string) => `${from} owes ${to} ${amount}`,
    square: 'You are all square',
    squareIn: (currency: string) => `You are all square in ${currency}`,
    settle: 'Settle up',
    others: 'Between others',
  },
  settle: {
    title: 'Settle up',
    description: (from: string, to: string) => `${from} paid ${to}.`,
    payingNotice:
      'This takes the money out of your account as an expense. Their account does not change until they add the payment to it.',
    receivingNotice:
      'This puts the money in your account. It does not count as income. Their account does not change until they add the payment to it.',
    addTitle: 'Add to my account',
    addPayingNotice:
      'This takes the money out of your account as an expense. The debt between you stays as it is.',
    addReceivingNotice:
      'This puts the money in your account. It does not count as income. The debt between you stays as it is.',
    paidFrom: 'Paid from',
    receivedIn: 'Received in',
    category: 'Category',
    chooseAccount: 'Choose an account',
    chooseCategory: 'Choose a category',
    noAccount: (currency: string) =>
      `You have no account in ${currency}. Add one first. For cash, add a cash account.`,
    goToAccounts: 'Go to accounts',
    optionsFailed: 'Could not load your accounts.',
    addSubmit: 'Add to account',
    addedToast: 'Added to your account.',
    amount: (currency: string) => `Amount in ${currency}`,
    date: 'Date',
    amountError: 'Enter an amount above zero.',
    submit: 'Record payment',
    recordedToast: 'Payment recorded.',
  },
  settlements: {
    title: 'Payments between members',
    loading: 'Loading payments',
    loadFailed: 'Could not load the payments.',
    empty: 'No payments recorded yet.',
    listLabel: 'Payments',
    row: (from: string, to: string) => `Paid by ${from}, received by ${to}`,
    inMyAccount: 'In your account',
    addToAccount: 'Add to my account',
    addLabel: (summary: string) => `Add to my account: ${summary}`,
    deleteLabel: (summary: string) => `Delete payment: ${summary}`,
    remove: {
      title: 'Delete this payment?',
      description: (from: string, to: string, amount: string) =>
        `${from} paid ${to} ${amount}. If you delete it, the balances go back to what they were before it.`,
      inAccount: 'It is also deleted from your account.',
    },
    deletedToast: 'Payment deleted.',
  },
  expenses: {
    title: 'Shared expenses',
    loading: 'Loading shared expenses',
    loadFailed: 'Could not load the shared expenses.',
    empty:
      'Nothing is shared yet. Open an expense in Transactions and turn on “Split this expense”.',
    listLabel: 'Shared expenses',
    paidBy: (name: string) => `Paid by ${name}`,
    yourShare: (amount: string) => `Your share ${amount}`,
    notInvolved: 'You are not part of this expense',
    showShares: 'Show everyone’s shares',
    hideShares: 'Hide shares',
    sharesLabel: (description: string) => `Shares of ${description}`,
  },
  people: {
    title: 'People',
    listLabel: 'People in this household',
    you: 'You',
    hasLeft: 'Left',
    leave: 'Leave household',
  },
  leave: {
    title: (name: string) => `Leave ${name}?`,
    description:
      'You will stop seeing its expenses and balances. You can only leave when you owe nothing and are owed nothing.',
    lastPerson:
      'You are the last person here. If you leave, the household and its whole history will be deleted.',
    submit: 'Leave',
    leftToast: 'You left the household.',
    notZero:
      'You can’t leave yet. Settle up first: record the payments that clear what you owe or are owed, then try again.',
  },
  invites: {
    title: 'Invite someone',
    description:
      'Create a link and send it to the person. It works for one person and expires after 7 days.',
    create: 'Create invite link',
    creating: 'Creating…',
    linkTitle: 'Invite link',
    linkDescription:
      'Send this link to one person. It works once and expires after 7 days. Anyone who has it can join, so only share it with the person you want.',
    linkOnlyNow: 'You can only see this link now. If you lose it, create a new one.',
    linkLabel: 'Invite link',
    copy: 'Copy link',
    copied: 'Link copied.',
    copyFailed: 'Could not copy. Select the link and copy it yourself.',
    done: 'Done',
    openTitle: 'Open invites',
    loadFailed: 'Could not load the open invites.',
    none: 'No open invites.',
    listLabel: 'Open invites',
    row: (name: string, expires: string) => `Made by ${name}, expires ${expires}`,
    revoke: 'Revoke',
    revokeLabel: (expires: string) => `Revoke the invite that expires ${expires}`,
    revokedToast: 'Invite revoked.',
  },
  join: joinMessages.en,
  split: splitMessages.en,
  errors: {
    HOUSEHOLD_NOT_FOUND: 'This household does not exist, or you are not in it.',
    INVITE_NOT_FOUND: 'This invite link is not valid. It may have expired or been used already.',
    SHARED_EXPENSE_NOT_FOUND: 'This shared expense no longer exists.',
    SETTLEMENT_NOT_FOUND: 'This payment no longer exists.',
    INVALID_SETTLEMENT:
      'This payment can’t be recorded. Check the amount, the account and the category.',
    SETTLEMENT_FORBIDDEN:
      'Only the people in the payment can record it, and only who recorded it can delete it.',
    SETTLEMENT_LOCKED: 'This payment involves someone who has left, so it can’t be deleted.',
    SETTLEMENT_IN_ACCOUNT:
      'The other person has this payment in their account. They have to delete it from their transactions first.',
    SETTLEMENT_ALREADY_ADDED: 'This payment is already in your account.',
    SETTLEMENT_MISMATCH:
      'This belongs to a household payment, so its amount and currency can’t change. Delete the payment in the household and record it again.',
    HOUSEHOLD_FULL: 'This household is full: it can have at most 20 people.',
    ALREADY_MEMBER: 'You are already in this household.',
    TOO_MANY_HOUSEHOLDS: 'You are in the most households you can be in (20).',
    TOO_MANY_INVITES: 'There are 20 open invites already. Revoke one first.',
    BALANCE_NOT_ZERO:
      'You can’t leave yet. Settle up first: record the payments that clear what you owe or are owed, then try again.',
  },
}

const tr: Translation<typeof en> = {
  title: 'Ev',
  description:
    'Birlikte yaşadığın ya da gezdiğin kişilerle masrafları paylaş, kimin kime borcu olduğunu gör.',
  loading: 'Evler yükleniyor',
  loadFailed: 'Evlerin yüklenemedi.',
  newHousehold: 'Yeni ev',
  listLabel: 'Evler',
  members: (count) => `${String(count)} kişi`,
  empty: {
    title: 'Henüz bir evin yok',
    description:
      'Ev, bazı masrafları paylaşan küçük bir gruptur: ortak daire ya da bir gezi gibi. Hangi harcamaları paylaşacağını sen seçersin, kimin kime borcu olduğunu o takip eder.',
    create: 'Ev oluştur',
  },
  form: {
    createTitle: 'Yeni ev',
    createDescription: 'Grubunun tanıyacağı bir ad ver.',
    renameTitle: 'Evin adını değiştir',
    renameDescription: 'Evdeki herkes yeni adı görür.',
    name: 'Ad',
    nameExample: 'Örneğin Bizim daire',
    enterName: 'Bir ad gir.',
    create: 'Evi oluştur',
    createdToast: 'Ev oluşturuldu.',
    renamedToast: 'Evin adı değişti.',
  },
  page: {
    allHouseholds: 'Tüm evler',
    notFoundTitle: 'Ev bulunamadı',
    notFound: 'Bu ev yok ya da içinde değilsin.',
    rename: 'Adını değiştir',
    privacy:
      'Üyeler yalnızca evle paylaşılan harcamaları görür. Birbirlerinin hesaplarını ya da diğer işlemlerini görmez.',
  },
  balances: {
    title: 'Kim kime borçlu',
    loading: 'Bakiyeler yükleniyor',
    loadFailed: 'Bakiyeler yüklenemedi.',
    you: 'Sen',
    left: (name) => `${name} (ayrıldı)`,
    someone: 'Biri',
    youOwe: (name, amount) => `${name} alacaklı: ${amount} borcun var`,
    owesYou: (name, amount) => `${name} sana borçlu: ${amount}`,
    between: (from, to, amount) => `${from} borçlu, ${to} alacaklı: ${amount}`,
    square: 'Borcun da alacağın da yok',
    squareIn: (currency) => `${currency}: borcun da alacağın da yok`,
    settle: 'Hesaplaş',
    others: 'Diğerlerinin arasında',
  },
  settle: {
    title: 'Hesaplaş',
    description: (from, to) => `Ödeyen: ${from}, alan: ${to}.`,
    payingNotice:
      'Para hesabından gider olarak düşer. Karşı tarafın hesabı, ödemeyi kendisi ekleyene kadar değişmez.',
    receivingNotice:
      'Para hesabına girer ama gelir sayılmaz. Karşı tarafın hesabı, ödemeyi kendisi ekleyene kadar değişmez.',
    addTitle: 'Hesabıma ekle',
    addPayingNotice: 'Para hesabından gider olarak düşer. Aranızdaki borç değişmez.',
    addReceivingNotice: 'Para hesabına girer ama gelir sayılmaz. Aranızdaki borç değişmez.',
    paidFrom: 'Paranın çıktığı hesap',
    receivedIn: 'Paranın girdiği hesap',
    category: 'Kategori',
    chooseAccount: 'Hesap seç',
    chooseCategory: 'Kategori seç',
    noAccount: (currency) =>
      `${currency} hesabın yok. Önce bir tane ekle. Nakit için nakit hesabı ekleyebilirsin.`,
    goToAccounts: 'Hesaplara git',
    optionsFailed: 'Hesapların yüklenemedi.',
    addSubmit: 'Hesaba ekle',
    addedToast: 'Hesabına eklendi.',
    amount: (currency) => `Tutar (${currency})`,
    date: 'Tarih',
    amountError: 'Sıfırdan büyük bir tutar gir.',
    submit: 'Ödemeyi kaydet',
    recordedToast: 'Ödeme kaydedildi.',
  },
  settlements: {
    title: 'Üyeler arası ödemeler',
    loading: 'Ödemeler yükleniyor',
    loadFailed: 'Ödemeler yüklenemedi.',
    empty: 'Henüz kayıtlı ödeme yok.',
    listLabel: 'Ödemeler',
    row: (from, to) => `Ödeyen: ${from}, alan: ${to}`,
    inMyAccount: 'Hesabında',
    addToAccount: 'Hesabıma ekle',
    addLabel: (summary) => `Hesabıma ekle: ${summary}`,
    deleteLabel: (summary) => `Ödemeyi sil: ${summary}`,
    remove: {
      title: 'Bu ödeme silinsin mi?',
      description: (from, to, amount) =>
        `Ödeyen: ${from}, alan: ${to}, tutar: ${amount}. Silersen bakiyeler bu ödemeden önceki haline döner.`,
      inAccount: 'Hesabındaki kaydı da silinir.',
    },
    deletedToast: 'Ödeme silindi.',
  },
  expenses: {
    title: 'Paylaşılan harcamalar',
    loading: 'Paylaşılan harcamalar yükleniyor',
    loadFailed: 'Paylaşılan harcamalar yüklenemedi.',
    empty:
      'Henüz paylaşılan bir şey yok. İşlemler sayfasında bir harcamayı açıp “Bu harcamayı paylaş” seçeneğini işaretle.',
    listLabel: 'Paylaşılan harcamalar',
    paidBy: (name) => `Ödeyen: ${name}`,
    yourShare: (amount) => `Payın: ${amount}`,
    notInvolved: 'Bu harcamada payın yok',
    showShares: 'Herkesin payını göster',
    hideShares: 'Payları gizle',
    sharesLabel: (description) => `Paylar: ${description}`,
  },
  people: {
    title: 'Kişiler',
    listLabel: 'Evdeki kişiler',
    you: 'Sen',
    hasLeft: 'Ayrıldı',
    leave: 'Evden ayrıl',
  },
  leave: {
    title: (name) => `Evden ayrıl: ${name}`,
    description:
      'Evin harcamalarını ve bakiyelerini artık göremezsin. Yalnızca kimseye borcun ve kimseden alacağın yokken ayrılabilirsin.',
    lastPerson: 'Evdeki son kişi sensin. Ayrılırsan ev ve tüm geçmişi silinir.',
    submit: 'Ayrıl',
    leftToast: 'Evden ayrıldın.',
    notZero:
      'Henüz ayrılamazsın. Önce hesaplaş: borcunu ya da alacağını kapatan ödemeleri kaydet, sonra tekrar dene.',
  },
  invites: {
    title: 'Birini davet et',
    description:
      'Bir bağlantı oluştur ve kişiye gönder. Tek kişi için geçerli ve 7 gün sonra süresi doluyor.',
    create: 'Davet bağlantısı oluştur',
    creating: 'Oluşturuluyor…',
    linkTitle: 'Davet bağlantısı',
    linkDescription:
      'Bu bağlantıyı tek bir kişiye gönder. Bir kez kullanılır ve 7 gün sonra geçersiz olur. Bağlantıya sahip olan herkes katılabilir, bu yüzden yalnızca istediğin kişiyle paylaş.',
    linkOnlyNow: 'Bağlantıyı yalnızca şimdi görebilirsin. Kaybedersen yenisini oluştur.',
    linkLabel: 'Davet bağlantısı',
    copy: 'Bağlantıyı kopyala',
    copied: 'Bağlantı kopyalandı.',
    copyFailed: 'Kopyalanamadı. Bağlantıyı seçip kendin kopyala.',
    done: 'Tamam',
    openTitle: 'Açık davetler',
    loadFailed: 'Açık davetler yüklenemedi.',
    none: 'Açık davet yok.',
    listLabel: 'Açık davetler',
    row: (name, expires) => `Davet eden: ${name}, bitiş: ${expires}`,
    revoke: 'İptal et',
    revokeLabel: (expires) => `${expires} tarihinde biten daveti iptal et`,
    revokedToast: 'Davet iptal edildi.',
  },
  join: joinMessages.tr,
  split: splitMessages.tr,
  errors: {
    HOUSEHOLD_NOT_FOUND: 'Bu ev yok ya da içinde değilsin.',
    INVITE_NOT_FOUND:
      'Bu davet bağlantısı geçerli değil. Süresi dolmuş ya da kullanılmış olabilir.',
    SHARED_EXPENSE_NOT_FOUND: 'Bu paylaşılan harcama artık yok.',
    SETTLEMENT_NOT_FOUND: 'Bu ödeme artık yok.',
    INVALID_SETTLEMENT: 'Bu ödeme kaydedilemedi. Tutarı, hesabı ve kategoriyi kontrol et.',
    SETTLEMENT_FORBIDDEN:
      'Ödemeyi yalnızca ödemedeki kişiler kaydedebilir, yalnızca kaydeden silebilir.',
    SETTLEMENT_LOCKED: 'Bu ödemede evden ayrılmış biri var, bu yüzden silinemez.',
    SETTLEMENT_IN_ACCOUNT:
      'Karşı taraf bu ödemeyi hesabına eklemiş. Önce kendi işlemlerinden silmesi gerekiyor.',
    SETTLEMENT_ALREADY_ADDED: 'Bu ödeme zaten hesabında.',
    SETTLEMENT_MISMATCH:
      'Bu kayıt bir ev ödemesine ait, bu yüzden tutarı ve para birimi değişemez. Evdeki ödemeyi silip yeniden kaydet.',
    HOUSEHOLD_FULL: 'Bu ev dolu: en fazla 20 kişi olabilir.',
    ALREADY_MEMBER: 'Zaten bu evdesin.',
    TOO_MANY_HOUSEHOLDS: 'Olabileceğin en fazla sayıda evdesin (20).',
    TOO_MANY_INVITES: 'Zaten 20 açık davet var. Önce birini iptal et.',
    BALANCE_NOT_ZERO:
      'Henüz ayrılamazsın. Önce hesaplaş: borcunu ya da alacağını kapatan ödemeleri kaydet, sonra tekrar dene.',
  },
}

export const householdsMessages = { en, tr }
