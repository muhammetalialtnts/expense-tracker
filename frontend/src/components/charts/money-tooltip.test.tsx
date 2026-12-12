import { render, screen } from '@testing-library/react'

import { formatApproximateMoney, formatMoney } from '@/lib/money'

import { MoneyTooltip } from './money-tooltip'

// The tooltip formats in the browser's locale; compare with formatMoney so any test machine passes.
// Exact `textContent`, since Intl may use no-break spaces that toHaveTextContent would not match.
describe('MoneyTooltip', () => {
  it('renders nothing while inactive', () => {
    const { container } = render(
      <MoneyTooltip currency="USD" active={false} payload={[{ value: 100 }]} />,
    )

    expect(container).toBeEmptyDOMElement()
  })

  it('shows the label and each series with formatMoney amounts', () => {
    render(
      <MoneyTooltip
        currency="USD"
        seriesLabels={{ incomeMinor: 'Income', expenseMinor: 'Expense' }}
        active
        label="Mar 2026"
        payload={[
          { dataKey: 'incomeMinor', name: 'incomeMinor', value: 310000, color: 'green' },
          { dataKey: 'expenseMinor', name: 'expenseMinor', value: 98005, color: 'red' },
        ]}
      />,
    )

    expect(screen.getByText('Mar 2026')).toBeInTheDocument()
    expect(screen.getByText('Income').nextSibling?.textContent).toBe(formatMoney(310000, 'USD'))
    expect(screen.getByText('Expense').nextSibling?.textContent).toBe(formatMoney(98005, 'USD'))
  })

  it('uses the item name when there is no series label (donut slices)', () => {
    render(
      <MoneyTooltip
        currency="TRY"
        hideLabel
        active
        label="ignored"
        payload={[{ dataKey: 'amountMinor', name: 'Food', value: 4250, payload: { fill: '#f00' } }]}
      />,
    )

    expect(screen.queryByText('ignored')).not.toBeInTheDocument()
    expect(screen.getByText('Food').nextSibling?.textContent).toBe(formatMoney(4250, 'TRY'))
  })

  it('puts a "≈" before converted amounts', () => {
    render(
      <MoneyTooltip
        currency="EUR"
        isApproximate
        active
        payload={[{ name: 'Food', value: 4250 }]}
      />,
    )

    expect(screen.getByText('Food').nextSibling?.textContent).toBe(
      formatApproximateMoney(4250, 'EUR'),
    )
    expect(screen.getByText('Food').nextSibling?.textContent).toMatch(/^≈/)
  })
})
