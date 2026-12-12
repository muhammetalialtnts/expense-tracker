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
  trends: {
    incomeExpense: (months: number) => `Income vs expense (${String(months)} months)`,
    incomeExpenseLoading: 'Loading income vs expense',
    incomeExpenseFailed: 'Could not load income vs expense.',
    balance: 'Balance trend',
    balanceLoading: 'Loading balance trend',
    balanceFailed: 'Could not load your balance trend.',
  },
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
  trends: {
    incomeExpense: (months) => `Gelir ve gider (${String(months)} ay)`,
    incomeExpenseLoading: 'Gelir ve gider yükleniyor',
    incomeExpenseFailed: 'Gelir ve gider yüklenemedi.',
    balance: 'Bakiye gidişatı',
    balanceLoading: 'Bakiye gidişatı yükleniyor',
    balanceFailed: 'Bakiye gidişatın yüklenemedi.',
  },
}

export const reportsMessages = { en, tr }
