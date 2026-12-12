import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { formatIsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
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

import type { Goal, GoalEntry } from '../api'

const GOALS_URL = '/api/v1/savings-goals'
const GOAL_URL = '/api/v1/savings-goals/{goal_id}'
const ENTRIES_URL = '/api/v1/savings-goals/{goal_id}/entries'
const ENTRY_URL = '/api/v1/savings-goals/{goal_id}/entries/{entry_id}'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const eur = (amountMinor: number) => formatMoney(amountMinor, 'EUR')

/** 11 December 2026, midday in London (the test user's time zone). */
const NOW = new Date('2026-12-11T12:00:00Z')

function makeGoal(n: number, overrides: Partial<Goal>): Goal {
  return {
    id: id(100 + n),
    name: 'Holiday',
    target_amount_minor: 100_000,
    currency: 'EUR',
    target_date: null,
    saved_minor: 0,
    remaining_minor: 100_000,
    is_reached: false,
    percent_saved: 0,
    monthly_plan: 'no_target_date',
    monthly_amount_minor: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

const holiday = makeGoal(1, {
  saved_minor: 40_000,
  remaining_minor: 60_000,
  percent_saved: 40,
  target_date: '2027-03-31',
  monthly_plan: 'save_monthly',
  monthly_amount_minor: 15_000,
})
const laptop = makeGoal(2, {
  name: 'Laptop',
  target_amount_minor: 90_000,
  saved_minor: 89_999,
  remaining_minor: 1,
  percent_saved: 99,
})
const bike = makeGoal(3, {
  name: 'Bike',
  target_amount_minor: 50_000,
  saved_minor: 50_000,
  remaining_minor: 0,
  percent_saved: 100,
  is_reached: true,
  monthly_plan: 'reached',
})
const camera = makeGoal(4, {
  name: 'Camera',
  target_date: '2026-11-30',
  monthly_plan: 'overdue',
})

function makeEntry(n: number, overrides: Partial<GoalEntry>): GoalEntry {
  return {
    id: id(200 + n),
    goal_id: holiday.id,
    amount_minor: 10_000,
    entry_date: '2026-12-01',
    note: null,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

function page(data: readonly unknown[]) {
  return okResult({ data, meta: { page: 1, page_size: 100, total: data.length } })
}

type ApiRoutes = Parameters<typeof mockApi>[0]

function mockGoals(list: () => MockResult, routes: Omit<ApiRoutes, 'get'> & { get?: object } = {}) {
  const { get, ...other } = routes
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [GOALS_URL]: list,
      ...get,
    },
    ...other,
  })
}

async function openGoals() {
  const user = userEvent.setup()
  const rendered = renderApp('/goals')
  await screen.findByRole('heading', { level: 1, name: 'Savings goals' })
  return { user, ...rendered }
}

const cardFor = (name: string) => screen.getByRole('listitem', { name })

describe('savings goals page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('list', () => {
    it('shows progress, saved of target, date and the monthly amount', async () => {
      mockGoals(() => page([holiday]))
      await openGoals()

      const card = await screen.findByRole('listitem', { name: 'Holiday' })
      expect(card).toHaveTextContent(`${eur(40_000)} of ${eur(100_000)} saved`)
      expect(card).toHaveTextContent('(40%)')
      expect(card).toHaveTextContent(`By ${formatIsoDate('2027-03-31')}`)
      expect(card).toHaveTextContent(`Save ${eur(15_000)} a month`)
      const bar = within(card).getByRole('progressbar', { name: 'Holiday saved' })
      expect(bar).toHaveAttribute('aria-valuenow', '40')
      expect(bar).toHaveAttribute('aria-valuetext', `40% saved, ${eur(40_000)} of ${eur(100_000)}`)
    })

    it('never shows 100% before the goal is reached, and says so when it is', async () => {
      mockGoals(() => page([laptop, bike]))
      await openGoals()

      await screen.findByRole('listitem', { name: 'Laptop' })
      expect(cardFor('Laptop')).toHaveTextContent('(99%)')
      expect(cardFor('Laptop')).not.toHaveTextContent('Goal reached')
      expect(cardFor('Bike')).toHaveTextContent('(100%)')
      expect(cardFor('Bike')).toHaveTextContent('Goal reached')
      expect(cardFor('Bike')).not.toHaveTextContent('a month')
    })

    it('says when the target date has passed instead of showing a monthly amount', async () => {
      mockGoals(() => page([camera]))
      await openGoals()

      const card = await screen.findByRole('listitem', { name: 'Camera' })
      expect(card).toHaveTextContent('The target date has passed')
      expect(card).not.toHaveTextContent('a month')
    })

    it('says in the interface that goals do not move money in the accounts', async () => {
      mockGoals(() => page([holiday]))
      await openGoals()

      expect(screen.getByText(/don’t move money in your accounts/)).toBeInTheDocument()
    })

    it('shows loading, then an empty state with a way to add a goal', async () => {
      mockGoals(() => page([]))
      renderApp('/goals')

      expect(await screen.findByLabelText('Loading savings goals')).toBeInTheDocument()
      expect(await screen.findByText('No savings goals yet')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Add a goal' })).toBeInTheDocument()
    })

    it('shows an error with a retry when the goals can’t be loaded', async () => {
      let isDown = true
      mockGoals(() => (isDown ? errorResult(500, 'INTERNAL_ERROR', 'boom') : page([holiday])))
      const { user } = await openGoals()

      expect(await screen.findByText('Could not load your savings goals.')).toBeInTheDocument()
      isDown = false
      await user.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await screen.findByRole('listitem', { name: 'Holiday' })).toBeInTheDocument()
    })

    it('disables taking money out of a goal with nothing in it', async () => {
      mockGoals(() => page([camera, holiday]))
      await openGoals()

      await screen.findByRole('listitem', { name: 'Camera' })
      expect(screen.getByRole('button', { name: 'Take out: Camera' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Take out: Holiday' })).toBeEnabled()
    })
  })

  describe('create and edit', () => {
    it('creates a goal in the user’s currency with the typed amount in minor units', async () => {
      const { postSpy } = mockGoals(() => page([]), {
        post: { [GOALS_URL]: okResult(makeGoal(9, { name: 'Car' }), 201) },
      })
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'Add a goal' }))
      const dialog = await screen.findByRole('dialog', { name: 'New savings goal' })
      await user.type(within(dialog).getByLabelText('Goal name'), 'Car')
      await user.type(within(dialog).getByLabelText('Amount (EUR)'), '2500.50')
      await user.click(within(dialog).getByRole('button', { name: 'Add goal' }))

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(GOALS_URL, {
          body: { name: 'Car', target_amount_minor: 250_050, currency: 'EUR', target_date: null },
        })
      })
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })
    })

    it('validates the form before sending anything', async () => {
      const { postSpy } = mockGoals(() => page([]))
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'Add a goal' }))
      const dialog = await screen.findByRole('dialog', { name: 'New savings goal' })
      await user.click(within(dialog).getByRole('button', { name: 'Add goal' }))

      expect(await within(dialog).findByText('Enter a name.')).toBeInTheDocument()
      expect(within(dialog).getByText(/Enter an amount above zero/)).toBeInTheDocument()
      expect(postSpy).not.toHaveBeenCalled()
    })

    it('edits a goal and sends only what changed', async () => {
      const { patchSpy } = mockGoals(() => page([holiday]), {
        patch: { [GOAL_URL]: okResult({ ...holiday, name: 'Trip' }) },
      })
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'Actions for Holiday' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
      const dialog = await screen.findByRole('dialog', { name: 'Edit Holiday' })
      const name = within(dialog).getByLabelText('Goal name')
      await user.clear(name)
      await user.type(name, 'Trip')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(GOAL_URL, {
          params: { path: { goal_id: holiday.id } },
          body: { name: 'Trip' },
        })
      })
    })

    it('can remove the target date', async () => {
      const { patchSpy } = mockGoals(() => page([holiday]), {
        patch: { [GOAL_URL]: okResult({ ...holiday, target_date: null }) },
      })
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'Actions for Holiday' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
      const dialog = await screen.findByRole('dialog', { name: 'Edit Holiday' })
      await user.click(within(dialog).getByRole('button', { name: 'Remove date' }))
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(GOAL_URL, {
          params: { path: { goal_id: holiday.id } },
          body: { target_date: null },
        })
      })
    })
  })

  describe('money', () => {
    it('adds money, dated today in the user’s time zone', async () => {
      const { postSpy } = mockGoals(() => page([holiday]), {
        post: { [ENTRIES_URL]: okResult(makeEntry(1, {}), 201) },
      })
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'Add money: Holiday' }))
      const dialog = await screen.findByRole('dialog', { name: 'Add money to Holiday' })
      expect(dialog).toHaveTextContent('Nothing moves in your accounts')
      await user.type(within(dialog).getByLabelText('Amount (EUR)'), '25.50')
      await user.click(within(dialog).getByRole('button', { name: 'Add' }))

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(ENTRIES_URL, {
          params: { path: { goal_id: holiday.id } },
          body: { amount_minor: 2550, entry_date: '2026-12-11', note: null },
        })
      })
    })

    it('takes money out as a negative amount', async () => {
      const { postSpy } = mockGoals(() => page([holiday]), {
        post: { [ENTRIES_URL]: okResult(makeEntry(1, { amount_minor: -500 }), 201) },
      })
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'Take out: Holiday' }))
      const dialog = await screen.findByRole('dialog', { name: 'Take money out of Holiday' })
      await user.type(within(dialog).getByLabelText('Amount (EUR)'), '5')
      await user.click(within(dialog).getByRole('button', { name: 'Take out' }))

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(ENTRIES_URL, {
          params: { path: { goal_id: holiday.id } },
          body: { amount_minor: -500, entry_date: '2026-12-11', note: null },
        })
      })
    })

    it('explains when more is taken out than is saved', async () => {
      mockGoals(() => page([holiday]), {
        post: { [ENTRIES_URL]: errorResult(409, 'GOAL_BALANCE_TOO_LOW', 'too low') },
      })
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'Take out: Holiday' }))
      const dialog = await screen.findByRole('dialog', { name: 'Take money out of Holiday' })
      await user.type(within(dialog).getByLabelText('Amount (EUR)'), '999')
      await user.click(within(dialog).getByRole('button', { name: 'Take out' }))

      expect(await within(dialog).findByText('There isn’t that much in this goal.')).toBeVisible()
    })
  })

  describe('history', () => {
    const entries = [
      makeEntry(1, { amount_minor: 10_000, entry_date: '2026-12-05', note: 'Birthday' }),
      makeEntry(2, { amount_minor: -2_000, entry_date: '2026-12-01' }),
    ]

    it('lists the entries and deletes one', async () => {
      const { deleteSpy } = mockGoals(() => page([holiday]), {
        get: { [ENTRIES_URL]: page(entries) },
        delete: { [ENTRY_URL]: noContentResult() },
      })
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'History: Holiday' }))
      const dialog = await screen.findByRole('dialog', { name: 'Holiday: history' })
      const list = await within(dialog).findByRole('list', { name: 'Entries' })
      const [first, second] = within(list).getAllByRole('listitem')
      expect(first).toHaveTextContent('Added')
      expect(first).toHaveTextContent('Birthday')
      expect(second).toHaveTextContent('Taken out')

      await user.click(
        within(dialog).getByRole('button', {
          name: `Delete entry: ${formatIsoDate('2026-12-05')}, ${formatMoney(10_000, 'EUR', { signDisplay: 'always' })}`,
        }),
      )

      await waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith(ENTRY_URL, {
          params: { path: { goal_id: holiday.id, entry_id: entries[0]?.id } },
        })
      })
    })

    it('shows an empty history', async () => {
      mockGoals(() => page([holiday]), { get: { [ENTRIES_URL]: page([]) } })
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'History: Holiday' }))

      expect(await screen.findByText('Nothing here yet. Add money to get started.')).toBeVisible()
    })
  })

  describe('delete', () => {
    it('asks first, then deletes the goal', async () => {
      const { deleteSpy } = mockGoals(() => page([holiday]), {
        delete: { [GOAL_URL]: noContentResult() },
      })
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'Actions for Holiday' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
      const dialog = await screen.findByRole('alertdialog', { name: 'Delete Holiday?' })
      expect(dialog).toHaveTextContent('Your accounts and transactions stay as they are')
      expect(deleteSpy).not.toHaveBeenCalled()
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

      await waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith(GOAL_URL, {
          params: { path: { goal_id: holiday.id } },
        })
      })
    })

    it('keeps the goal when the confirmation is cancelled', async () => {
      const { deleteSpy } = mockGoals(() => page([holiday]))
      const { user } = await openGoals()

      await user.click(await screen.findByRole('button', { name: 'Actions for Holiday' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
      const dialog = await screen.findByRole('alertdialog', { name: 'Delete Holiday?' })
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

      expect(deleteSpy).not.toHaveBeenCalled()
      expect(screen.getByRole('listitem', { name: 'Holiday' })).toBeInTheDocument()
    })
  })
})
