import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { formatMoney } from '@/lib/money'
import { errorResult, healthy, mockApi, noContentResult, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { Product } from '../api'

const PRODUCTS_URL = '/api/v1/tracked-products'
const REFRESH_URL = '/api/v1/tracked-products/refresh'
const PRODUCT_URL = '/api/v1/tracked-products/{product_id}'
const LINK = 'https://www.trendyol.com/moen/masaj-aleti-p-1'

/** Testing Library turns the no-break space after the currency into a normal one. */
const tl = (amountMinor: number) => formatMoney(amountMinor, 'TRY').replace(/\s/g, ' ')

const massager: Product = {
  id: '00000000-0000-4000-8000-000000000101',
  shop: 'trendyol',
  url: LINK,
  name: 'Massager',
  currency: 'TRY',
  price_minor: 180_000,
  added_price_minor: 200_000,
  lowest_price_minor: 170_000,
  is_in_stock: true,
  checked_at: '2026-12-11T12:00:00Z',
  is_readable: true,
  created_at: '2026-12-01T00:00:00Z',
}

const list = (...products: Product[]) => okResult({ data: products })

function openPage({ get, ...other }: Parameters<typeof mockApi>[0] = {}) {
  mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [PRODUCTS_URL]: list(massager),
      ...get,
    },
    post: { [REFRESH_URL]: list(massager) },
    ...other,
  })
  renderApp('/products')
}

const card = (name = 'Massager') => screen.findByRole('listitem', { name })

describe('ProductsPage', () => {
  it('shows the price, how it changed and the lowest one', async () => {
    openPage()

    const product = within(await card())
    expect(product.getByText(tl(180_000))).toBeInTheDocument()
    expect(product.getByText(`${tl(20_000)} cheaper than when you added it`)).toBeInTheDocument()
    expect(product.getByText(`Lowest seen: ${tl(170_000)}`)).toBeInTheDocument()
    expect(product.getByText('Trendyol')).toBeInTheDocument()
    expect(product.getByRole('link')).toHaveAttribute('href', LINK)
    expect(product.queryByText('Out of stock')).not.toBeInTheDocument()
  })

  it('has old prices read again and shows the new ones', async () => {
    let isRefreshed = false
    openPage({
      get: {
        [PRODUCTS_URL]: () => list(isRefreshed ? { ...massager, price_minor: 210_000 } : massager),
      },
      post: {
        [REFRESH_URL]: () => {
          isRefreshed = true
          return list()
        },
      },
    })

    expect(await screen.findByText(tl(210_000))).toBeInTheDocument()
    expect(screen.getByText(`${tl(10_000)} more than when you added it`)).toBeInTheDocument()
  })

  it('keeps the known prices when new ones cannot be read', async () => {
    openPage({
      get: { [PRODUCTS_URL]: list({ ...massager, is_readable: false, is_in_stock: false }) },
      post: { [REFRESH_URL]: errorResult(503, 'SERVICE_UNAVAILABLE') },
    })

    const product = within(await card())
    expect(product.getByText(tl(180_000))).toBeInTheDocument()
    expect(product.getByText('Out of stock')).toBeInTheDocument()
    expect(product.getByText(/couldn’t read the price/)).toBeInTheDocument()
    expect(await screen.findByText(/latest prices could not be checked/)).toBeInTheDocument()
  })

  it('adds a product by its link', async () => {
    let products: Product[] = []
    openPage({
      get: { [PRODUCTS_URL]: () => list(...products) },
      post: {
        [REFRESH_URL]: () => list(...products),
        [PRODUCTS_URL]: () => {
          products = [massager]
          return okResult(massager)
        },
      },
    })
    const user = userEvent.setup()
    expect(await screen.findByText('No products yet')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add product' }))
    expect(await screen.findByText('Paste a product link.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Product link'), LINK)
    await user.click(screen.getByRole('button', { name: 'Add product' }))

    expect(await card()).toBeInTheDocument()
    expect(screen.getByLabelText('Product link')).toHaveValue('')
  })

  it.each([
    [400, 'PRODUCT_LINK_UNSUPPORTED', /Shops that work: Trendyol/],
    [503, 'PRODUCT_UNREADABLE', /didn’t give us a price/],
    [409, 'PRODUCT_ALREADY_TRACKED', /already on your list/],
    [409, 'TOO_MANY_PRODUCTS', /Your list is full/],
  ])('explains why a link was not added (%i %s)', async (status, code, message) => {
    openPage({
      post: { [REFRESH_URL]: list(massager), [PRODUCTS_URL]: errorResult(status, code) },
    })
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Product link'), LINK)
    await user.click(screen.getByRole('button', { name: 'Add product' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByLabelText('Product link')).toHaveValue(LINK)
  })

  it('deletes a product after asking', async () => {
    let products = [massager]
    openPage({
      get: { [PRODUCTS_URL]: () => list(...products) },
      delete: {
        [PRODUCT_URL]: () => {
          products = []
          return noContentResult()
        },
      },
    })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Delete Massager' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }),
    )

    await waitFor(() => {
      expect(screen.getByText('No products yet')).toBeInTheDocument()
    })
  })

  it('offers to try again when the list cannot be loaded', async () => {
    openPage({ get: { [PRODUCTS_URL]: errorResult(500, 'INTERNAL_ERROR') } })

    expect(await screen.findByText('Could not load your products.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
