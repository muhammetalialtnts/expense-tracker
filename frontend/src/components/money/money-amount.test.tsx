import { render as renderUi, screen } from '@testing-library/react'
import type { ReactElement } from 'react'

import { LanguageProvider } from '@/i18n/language-provider'
import { formatMoney } from '@/lib/money'

import { MoneyAmount } from './money-amount'

const render = (ui: ReactElement) => renderUi(ui, { wrapper: LanguageProvider })

describe('MoneyAmount', () => {
  it('writes an exact amount as plain text', () => {
    const { container } = render(<MoneyAmount amountMinor={1250} currency="EUR" />)

    expect(container.textContent).toBe(formatMoney(1250, 'EUR'))
  })

  it('shows "≈" to the eye and "approximately" to screen readers', () => {
    const { container } = render(<MoneyAmount amountMinor={1250} currency="EUR" isApproximate />)

    expect(container).toHaveTextContent('≈')
    expect(screen.getByText('≈', { exact: false })).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('approximately')).toHaveClass('sr-only')
    expect(container.textContent).toContain(formatMoney(1250, 'EUR'))
  })
})
