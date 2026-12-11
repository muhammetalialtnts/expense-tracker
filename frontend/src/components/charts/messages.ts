import type { Translation } from '@/i18n/types'

const en = {
  noData: 'No data yet',
  category: 'Category',
  amount: 'Amount',
  share: 'Share',
  total: 'Total',
  date: 'Date',
  period: 'Period',
  income: 'Income',
  expense: 'Expense',
  balance: 'Balance',
  spendingByCategory: 'Spending by category',
  spendingEmpty: 'Spending by category appears here once you record expenses.',
  incomeVsExpense: 'Income vs expense',
  incomeExpenseEmpty: 'Income and expenses per period appear here once you record transactions.',
  balanceTrend: 'Balance trend',
  balanceEmpty: 'Your balance over time appears here once you have accounts and transactions.',
}

const tr: Translation<typeof en> = {
  noData: 'Henüz veri yok',
  category: 'Kategori',
  amount: 'Tutar',
  share: 'Pay',
  total: 'Toplam',
  date: 'Tarih',
  period: 'Dönem',
  income: 'Gelir',
  expense: 'Gider',
  balance: 'Bakiye',
  spendingByCategory: 'Kategorilere göre harcama',
  spendingEmpty: 'Gider kaydettiğinde kategorilere göre harcamaların burada görünür.',
  incomeVsExpense: 'Gelir ve gider',
  incomeExpenseEmpty: 'İşlem kaydettiğinde dönemlere göre gelir ve giderlerin burada görünür.',
  balanceTrend: 'Bakiye gidişatı',
  balanceEmpty: 'Hesap ve işlem ekledikçe bakiyenin zaman içindeki değişimi burada görünür.',
}

export const chartMessages = { en, tr }
