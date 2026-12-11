import type { Translation } from '@/i18n/types'

const en = {
  title: 'Reports',
  downloadCsv: 'Download CSV',
  csvNote:
    'The CSV has every transaction in this date range, in all accounts and currencies, and opens in Excel or any spreadsheet.',
  show: 'Show',
  kinds: { expense: 'Expenses', income: 'Income' },
  breakdownTitle: { expense: 'Expenses by category', income: 'Income by category' },
  breakdownLoading: {
    expense: 'Loading expenses by category',
    income: 'Loading income by category',
  },
  emptyPeriod: { expense: 'No expenses in this period.', income: 'No income in this period.' },
  loadFailed: 'Could not load the report.',
  tableLabel: 'Category totals',
}

const tr: Translation<typeof en> = {
  title: 'Raporlar',
  downloadCsv: 'CSV indir',
  csvNote:
    'CSV dosyası bu tarih aralığındaki tüm hesaplardan ve para birimlerinden her işlemi içerir; Excel ya da herhangi bir tablo programında açılır.',
  show: 'Göster',
  kinds: { expense: 'Giderler', income: 'Gelir' },
  breakdownTitle: { expense: 'Kategorilere göre giderler', income: 'Kategorilere göre gelir' },
  breakdownLoading: {
    expense: 'Kategorilere göre giderler yükleniyor',
    income: 'Kategorilere göre gelir yükleniyor',
  },
  emptyPeriod: { expense: 'Bu dönemde gider yok.', income: 'Bu dönemde gelir yok.' },
  loadFailed: 'Rapor yüklenemedi.',
  tableLabel: 'Kategori toplamları',
}

export const reportsMessages = { en, tr }
