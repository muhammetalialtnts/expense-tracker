import type { Translation } from '@/i18n/types'

const en = {
  button: 'Ask in your own words',
  title: 'Search in your own words',
  description:
    'For example “Where is the receipt for the headphones?”. To search, AI looks at all your transactions, and they are sent to Google for this.',
  label: 'What are you looking for?',
  search: 'Search',
  searching: 'Searching…',
  transactions: 'Transactions',
  help: 'Help',
  noPayee: 'No name',
  receipts: (count: string) => `Receipts: ${count}`,
  open: (name: string) => `Open ${name}`,
  nothing: 'Nothing fits this search. Try other words.',
  incomplete: 'You have many transactions, so not all were searched. Search again to continue.',
  unread: (count: string) => `Receipts whose text can’t be searched yet: ${count}`,
  read: 'Read older receipts',
  reading: 'Reading…',
  readHint: 'Reads up to 5 at a time. Each counts as one AI use.',
  readDone: (count: string) => `Receipts read: ${count}. Search again to find them.`,
}

const tr: Translation<typeof en> = {
  button: 'Kendi cümlenle ara',
  title: 'Kendi cümlenle ara',
  description:
    'Örneğin “Kulaklığın fişi nerede?”. Yapay zekâ arama için tüm işlemlerine bakar ve bunun için işlemlerin Google’a gönderilir.',
  label: 'Ne arıyorsun?',
  search: 'Ara',
  searching: 'Aranıyor…',
  transactions: 'İşlemler',
  help: 'Yardım',
  noPayee: 'İsimsiz',
  receipts: (count) => `Fiş sayısı: ${count}`,
  open: (name) => `Aç: ${name}`,
  nothing: 'Aramana uyan bir şey yok. Başka kelimeler dene.',
  incomplete: 'Çok işlemin olduğu için hepsine bakılamadı. Devam etmek için yeniden ara.',
  unread: (count) => `Henüz metni aranamayan fiş sayısı: ${count}`,
  read: 'Eski fişleri oku',
  reading: 'Okunuyor…',
  readHint: 'Her seferinde en fazla 5 fiş okur. Her fiş bir yapay zekâ hakkı kullanır.',
  readDone: (count) => `Okunan fiş sayısı: ${count}. Bulmak için yeniden ara.`,
}

export const semanticSearchMessages = { en, tr }
