import { render as renderUi, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'

import { formatMoney } from '@/lib/money'

import { BalanceTrendChart } from './balance-trend-chart'
import { CategorySpendingChart } from './category-spending-chart'
import {
  type BalancePoint,
  type CategorySpending,
  formatShare,
  type IncomeExpensePeriod,
} from './chart-format'
import { IncomeExpenseChart } from './income-expense-chart'
import { LanguageProvider } from '@/i18n/language-provider'

/** Charts read their labels from the language context. */
const render = (ui: ReactElement) => renderUi(ui, { wrapper: LanguageProvider })

const spending: CategorySpending[] = [
  { categoryId: 'c-food', name: 'Food', color: '#ef4444', amountMinor: 7500 },
  { categoryId: 'c-rent', name: 'Rent', color: '#3b82f6', amountMinor: 22500 },
  { categoryId: 'c-gifts', name: 'Gifts', color: '#ec4899', amountMinor: 0 },
]

const periods: IncomeExpensePeriod[] = [
  { period: '2026-02', label: 'Feb 2026', incomeMinor: 300000, expenseMinor: 120050 },
  { period: '2026-03', label: 'Mar 2026', incomeMinor: 310000, expenseMinor: 98000 },
]

const balances: BalancePoint[] = [
  { date: '2026-03-01', label: '1 Mar', balanceMinor: 150000 },
  { date: '2026-03-15', label: '15 Mar', balanceMinor: -2500 },
]

// Charts format in the browser's locale; expectations use the same helpers so any machine passes.
const usd = (amountMinor: number) => formatMoney(amountMinor, 'USD')
const eur = (amountMinor: number) => formatMoney(amountMinor, 'EUR')

/** The rows of the chart's screen-reader table, each as an array of cell texts. */
function tableRows(figureName: string): string[][] {
  const figure = screen.getByRole('figure', { name: figureName })
  const table = within(figure).getByRole('table', { hidden: true })
  return within(table)
    .getAllByRole('row', { hidden: true })
    .map((row) => Array.from(row.querySelectorAll('th, td'), (cell) => cell.textContent))
}

describe('CategorySpendingChart', () => {
  it('lists the categories with amounts and shares in an accessible table, largest first', () => {
    render(<CategorySpendingChart data={spending} currency="USD" />)

    expect(tableRows('Spending by category')).toEqual([
      ['Category', 'Amount', 'Share'],
      ['Rent', usd(22500), formatShare(3, 4)],
      ['Food', usd(7500), formatShare(1, 4)],
    ])
  })

  it('shows the total in the middle of the donut', () => {
    const { container } = render(<CategorySpendingChart data={spending} currency="USD" />)

    expect(container.textContent).toContain(`${usd(30000)}Total`)
  })

  it('shows an empty state when nothing was spent', () => {
    render(<CategorySpendingChart data={spending.slice(2)} currency="USD" />)

    const figure = screen.getByRole('figure', { name: 'Spending by category' })
    expect(within(figure).getByText('No data yet')).toBeInTheDocument()
    expect(within(figure).queryByRole('table', { hidden: true })).not.toBeInTheDocument()
  })
})

describe('IncomeExpenseChart', () => {
  it('describes every period in an accessible table', () => {
    render(<IncomeExpenseChart data={periods} currency="USD" title="Last 6 months" />)

    expect(tableRows('Last 6 months')).toEqual([
      ['Period', 'Income', 'Expense'],
      ['Feb 2026', usd(300000), usd(120050)],
      ['Mar 2026', usd(310000), usd(98000)],
    ])
  })

  it('shows an empty state when every period is zero', () => {
    render(
      <IncomeExpenseChart
        data={[{ period: '2026-03', label: 'Mar 2026', incomeMinor: 0, expenseMinor: 0 }]}
        currency="USD"
      />,
    )

    expect(screen.getByRole('figure', { name: 'Income vs expense' })).toHaveTextContent(
      'No data yet',
    )
  })
})

describe('BalanceTrendChart', () => {
  it('describes every point, including negative balances', () => {
    render(<BalanceTrendChart data={balances} currency="EUR" />)

    expect(tableRows('Balance trend')).toEqual([
      ['Date', 'Balance'],
      ['1 Mar', eur(150000)],
      ['15 Mar', eur(-2500)],
    ])
  })

  it('shows an empty state without points', () => {
    render(<BalanceTrendChart data={[]} currency="EUR" />)

    expect(screen.getByRole('figure', { name: 'Balance trend' })).toHaveTextContent('No data yet')
  })
})
