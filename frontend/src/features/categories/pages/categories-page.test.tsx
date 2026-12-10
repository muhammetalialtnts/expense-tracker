import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  errorResult,
  healthy,
  mockApi,
  type MockResult,
  noContentResult,
  okResult,
  testUser,
} from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { Category } from '../api'

const CATEGORIES_URL = '/api/v1/categories'
const CATEGORY_URL = '/api/v1/categories/{category_id}'

function makeCategory(id: number, overrides: Partial<Category>): Category {
  return {
    id: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
    name: 'Food',
    kind: 'expense',
    color: '#f97316',
    icon: 'utensils',
    parent_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const food = makeCategory(1, { name: 'Food' })
const groceries = makeCategory(2, { name: 'Groceries', parent_id: food.id, icon: 'shopping-cart' })
const rent = makeCategory(3, { name: 'Rent', color: '#8b5cf6', icon: 'house' })
const salary = makeCategory(4, {
  name: 'Salary',
  kind: 'income',
  color: '#22c55e',
  icon: 'banknote',
})
const defaults = [food, groceries, rent, salary]

function page(categories: readonly Category[]) {
  return okResult({
    data: categories,
    meta: { page: 1, page_size: 100, total: categories.length },
  })
}

type ApiRoutes = Parameters<typeof mockApi>[0]

/** Signed in as `testUser`, with `list` answering `GET /categories`. */
function mockCategories(list: () => MockResult, routes: Omit<ApiRoutes, 'get'> = {}) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [CATEGORIES_URL]: list,
    },
    ...routes,
  })
}

async function openCategories() {
  const user = userEvent.setup()
  renderApp('/categories')
  await screen.findByRole('heading', { level: 1, name: 'Categories' })
  return user
}

async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string, action: string) {
  await user.click(await screen.findByRole('button', { name: `Actions for ${name}` }))
  await user.click(await screen.findByRole('menuitem', { name: action }))
}

describe('categories page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('groups categories by kind with subcategories under their parent', async () => {
    mockCategories(() => page(defaults))
    await openCategories()

    const expenses = await screen.findByRole('list', { name: 'Expense categories' })
    expect(
      within(expenses)
        .getAllByRole('listitem')
        .map((item) => item.getAttribute('aria-label')),
    ).toEqual(['Food', 'Groceries', 'Rent'])
    expect(within(expenses).getByRole('listitem', { name: 'Groceries' })).toHaveClass('ps-10')
    const income = screen.getByRole('list', { name: 'Income categories' })
    expect(within(income).getByRole('listitem', { name: 'Salary' })).toBeInTheDocument()
  })

  it('says when a kind has no categories', async () => {
    mockCategories(() => page([food]))
    await openCategories()

    expect(await screen.findByText('No income categories yet.')).toBeInTheDocument()
  })

  it('offers a retry when loading fails', async () => {
    let calls = 0
    mockCategories(() => {
      calls += 1
      return calls === 1 ? errorResult(500, 'INTERNAL_ERROR') : page(defaults)
    })
    const user = await openCategories()

    await screen.findByText('Could not load your categories.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('listitem', { name: 'Salary' })).toBeInTheDocument()
  })

  it('creates a subcategory with the chosen colour and icon', async () => {
    const created = makeCategory(5, { name: 'Bonus', kind: 'income' })
    const { postSpy } = mockCategories(() => page(defaults), {
      post: { [CATEGORIES_URL]: okResult(created, 201) },
    })
    const user = await openCategories()
    await screen.findByRole('listitem', { name: 'Salary' })

    await user.click(screen.getByRole('button', { name: 'New income category' }))
    const dialog = await screen.findByRole('dialog', { name: 'New income category' })
    await user.type(within(dialog).getByLabelText('Name'), 'Bonus')
    await user.click(within(dialog).getByRole('combobox', { name: 'Parent category' }))
    await user.click(await screen.findByRole('option', { name: 'Salary' }))
    await user.click(within(dialog).getByRole('radio', { name: 'Green' }))
    await user.click(within(dialog).getByRole('radio', { name: 'Trending up' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add category' }))

    expect(await screen.findByText('Bonus added.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(CATEGORIES_URL, {
      body: {
        name: 'Bonus',
        kind: 'income',
        color: '#22c55e',
        icon: 'trending-up',
        parent_id: salary.id,
      },
    })
  })

  it('shows a taken name on the name field', async () => {
    mockCategories(() => page(defaults), {
      post: { [CATEGORIES_URL]: errorResult(409, 'CATEGORY_NAME_TAKEN') },
    })
    const user = await openCategories()
    await screen.findByRole('listitem', { name: 'Food' })

    await user.click(screen.getByRole('button', { name: 'New expense category' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Name'), 'Food')
    await user.click(within(dialog).getByRole('button', { name: 'Add category' }))

    expect(
      await within(dialog).findByText('This name is already used at this level.'),
    ).toBeInTheDocument()
  })

  it('edits only the changed fields', async () => {
    const { patchSpy } = mockCategories(() => page(defaults), {
      patch: { [CATEGORY_URL]: okResult({ ...rent, color: '#ef4444' }) },
    })
    const user = await openCategories()

    await openMenu(user, 'Rent', 'Edit')
    const dialog = await screen.findByRole('dialog', { name: 'Edit category' })
    expect(within(dialog).getByRole('radio', { name: 'Violet' })).toBeChecked()
    await user.click(within(dialog).getByRole('radio', { name: 'Red' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Rent saved.')).toBeInTheDocument()
    expect(patchSpy).toHaveBeenCalledWith(CATEGORY_URL, {
      params: { path: { category_id: rent.id } },
      body: { color: '#ef4444' },
    })
  })

  it('deletes a category without transactions', async () => {
    const { deleteSpy } = mockCategories(() => page(defaults), {
      delete: { [CATEGORY_URL]: noContentResult() },
    })
    const user = await openCategories()

    await openMenu(user, 'Rent', 'Delete')
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete Rent?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Rent deleted.')).toBeInTheDocument()
    expect(deleteSpy).toHaveBeenCalledWith(CATEGORY_URL, {
      params: { path: { category_id: rent.id } },
    })
  })

  it('asks where to move transactions before deleting', async () => {
    const { deleteSpy } = mockCategories(() => page(defaults), {
      delete: {
        [CATEGORY_URL]: (init) => {
          const { params } = init as { params: { query?: { replacement_id: string } } }
          return params.query ? noContentResult() : errorResult(409, 'CATEGORY_HAS_TRANSACTIONS')
        },
      },
    })
    const user = await openCategories()

    await openMenu(user, 'Rent', 'Delete')
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await within(dialog).findByText(/Rent has transactions/)
    await user.click(within(dialog).getByRole('button', { name: 'Move and delete' }))
    expect(
      await within(dialog).findByText('Choose a category for its transactions.'),
    ).toBeInTheDocument()

    await user.click(within(dialog).getByRole('combobox', { name: 'Move transactions to' }))
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['Food', 'Groceries'])
    await user.click(screen.getByRole('option', { name: 'Groceries' }))
    await user.click(within(dialog).getByRole('button', { name: 'Move and delete' }))

    expect(await screen.findByText('Rent deleted.')).toBeInTheDocument()
    expect(deleteSpy).toHaveBeenLastCalledWith(CATEGORY_URL, {
      params: { path: { category_id: rent.id }, query: { replacement_id: groceries.id } },
    })
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
  })

  it('explains that a category with subcategories cannot be deleted', async () => {
    const { deleteSpy } = mockCategories(() => page(defaults))
    const user = await openCategories()

    await openMenu(user, 'Food', 'Delete')
    const dialog = await screen.findByRole('alertdialog')

    expect(dialog).toHaveTextContent('Food has a subcategory.')
    expect(within(dialog).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(deleteSpy).not.toHaveBeenCalled()
  })
})
