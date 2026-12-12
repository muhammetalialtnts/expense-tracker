import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { callsTo, errorResult, healthy, mockApi, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import { HOUSEHOLD_ID, id, makeDetail, makeHousehold, pageOf } from '../test-data'

const HOUSEHOLDS_URL = '/api/v1/households'
const HOUSEHOLD_URL = '/api/v1/households/{household_id}'

function mockHouseholds(
  list: ReturnType<typeof okResult>,
  post: Parameters<typeof mockApi>[0]['post'] = {},
) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [HOUSEHOLDS_URL]: list,
      [HOUSEHOLD_URL]: okResult(makeDetail()),
      [`${HOUSEHOLD_URL}/balances`]: okResult({ balances: [], suggestions: [] }),
      [`${HOUSEHOLD_URL}/expenses`]: okResult(pageOf([])),
      [`${HOUSEHOLD_URL}/settlements`]: okResult(pageOf([])),
      [`${HOUSEHOLD_URL}/invites`]: okResult(pageOf([])),
    },
    post,
  })
}

describe('households page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('has a sidebar item called Household', async () => {
    mockHouseholds(okResult(pageOf([])))
    renderApp('/households')

    const nav = await screen.findByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Household' })).toHaveAttribute(
      'href',
      '/households',
    )
  })

  it('explains what a household is for and offers to create one when there is none', async () => {
    mockHouseholds(okResult(pageOf([])))
    renderApp('/households')

    expect(await screen.findByText('No household yet')).toBeInTheDocument()
    expect(screen.getByText(/small group, like a flat or a trip/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create a household' })).toBeInTheDocument()
  })

  it('creates a household and opens it', async () => {
    const created = makeHousehold({ member_count: 1 })
    const { postSpy } = mockHouseholds(okResult(pageOf([])), {
      [HOUSEHOLDS_URL]: okResult(created, 201),
    })
    const user = userEvent.setup()
    const { router } = renderApp('/households')

    await user.click(await screen.findByRole('button', { name: 'Create a household' }))
    const dialog = await screen.findByRole('dialog', { name: 'New household' })
    await user.click(within(dialog).getByRole('button', { name: 'Create household' }))
    expect(await within(dialog).findByText('Enter a name.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Name'), '  Our flat ')
    await user.click(within(dialog).getByRole('button', { name: 'Create household' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Our flat' })).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(HOUSEHOLDS_URL, { body: { name: 'Our flat' } })
    expect(router.state.location.pathname).toBe(`/households/${HOUSEHOLD_ID}`)
  })

  it('goes straight to the household when there is exactly one', async () => {
    mockHouseholds(okResult(pageOf([makeHousehold()])))
    const { router } = renderApp('/households')

    expect(await screen.findByRole('heading', { level: 1, name: 'Our flat' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/households/${HOUSEHOLD_ID}`)
  })

  it('lists the households when there are several', async () => {
    mockHouseholds(
      okResult(
        pageOf([makeHousehold(), makeHousehold({ id: id(901), name: 'Trip', member_count: 1 })]),
      ),
    )
    renderApp('/households')

    const list = await screen.findByRole('list', { name: 'Households' })
    expect(within(list).getByRole('link', { name: 'Our flat' })).toHaveAttribute(
      'href',
      `/households/${HOUSEHOLD_ID}`,
    )
    expect(within(list).getByText('1 person')).toBeInTheDocument()
    expect(within(list).getByText('3 people')).toBeInTheDocument()
  })

  it('offers a retry when loading fails', async () => {
    const user = userEvent.setup()
    const { getSpy } = mockHouseholds(errorResult(500, 'INTERNAL_ERROR'))
    renderApp('/households')

    expect(await screen.findByText('Could not load your households.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New household' })).toBeDisabled()
    const countLoads = () => callsTo(getSpy, HOUSEHOLDS_URL).length
    const before = countLoads()
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() => {
      expect(countLoads()).toBeGreaterThan(before)
    })
  })
})
