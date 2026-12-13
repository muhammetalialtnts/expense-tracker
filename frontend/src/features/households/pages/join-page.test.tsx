import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  callsTo,
  errorResult,
  healthy,
  mockApi,
  type MockResult,
  notAuthenticated,
  okResult,
  testUser,
} from '@/test/api-mock'
import { renderApp } from '@/test/render'

import { HOUSEHOLD_ID, makeHousehold, makeDetail, pageOf } from '../test-data'

const PREVIEW_URL = '/api/v1/household-invites/preview'
const ACCEPT_URL = '/api/v1/household-invites/accept'
const LOGIN_URL = '/api/v1/auth/login'
const REGISTER_URL = '/api/v1/auth/register'
const SETUP_COMPLETE_URL = '/api/v1/me/setup-complete'
const JOIN_PATH = '/households/join#tok-123'

const PREVIEW = { household_name: 'Our flat', invited_by_name: 'Ayşe' }

type ApiRoutes = Parameters<typeof mockApi>[0]

function mockSignedInServer(routes: Omit<ApiRoutes, 'get'> = {}) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/households': okResult(pageOf([makeHousehold()])),
      '/api/v1/households/{household_id}': okResult(makeDetail()),
      '/api/v1/households/{household_id}/balances': okResult({ balances: [], suggestions: [] }),
      '/api/v1/households/{household_id}/expenses': okResult(pageOf([])),
      '/api/v1/households/{household_id}/settlements': okResult(pageOf([])),
      '/api/v1/households/{household_id}/invites': okResult(pageOf([])),
    },
    ...routes,
    post: { [PREVIEW_URL]: okResult(PREVIEW), ...routes.post },
  })
}

function openJoin(path = JOIN_PATH) {
  const user = userEvent.setup()
  const rendered = renderApp(path)
  return { user, ...rendered }
}

describe('join page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the household and who invited, with the privacy promise', async () => {
    mockSignedInServer()
    openJoin()

    expect(await screen.findByText('Our flat')).toBeInTheDocument()
    expect(screen.getByText('Ayşe invited you to join')).toBeInTheDocument()
    expect(
      screen.getByText(/never each other’s accounts or other transactions/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Join' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Not now' })).toHaveAttribute('href', '/households')
  })

  it('asks the server about the token once, and not again when the window gains focus', async () => {
    const { postSpy } = mockSignedInServer()
    openJoin()
    await screen.findByText('Our flat')

    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('online'))
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(callsTo(postSpy, PREVIEW_URL)).toEqual([[PREVIEW_URL, { body: { token: 'tok-123' } }]])
  })

  it('joins and opens the household', async () => {
    const { postSpy } = mockSignedInServer({
      post: { [ACCEPT_URL]: okResult(makeHousehold()) },
    })
    const { user, router } = openJoin()

    await user.click(await screen.findByRole('button', { name: 'Join' }))

    expect(await screen.findByText('You joined the household.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(ACCEPT_URL, { body: { token: 'tok-123' } })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/households/${HOUSEHOLD_ID}`)
    })
    expect(router.state.location.hash).toBe('')
    expect(await screen.findByRole('heading', { level: 1, name: 'Our flat' })).toBeInTheDocument()
  })

  it('says an invite is needed when the link has no token', async () => {
    const { postSpy } = mockSignedInServer()
    openJoin('/households/join')

    expect(await screen.findByRole('alert')).toHaveTextContent('needs an invite link')
    expect(postSpy).not.toHaveBeenCalledWith(PREVIEW_URL, expect.anything())
  })

  it('gives one message for an invalid, expired or used link, and no retry', async () => {
    mockSignedInServer({
      post: { [PREVIEW_URL]: errorResult(404, 'INVITE_NOT_FOUND', 'Raw English') },
    })
    openJoin()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('not valid any more')
    expect(alert).not.toHaveTextContent('Raw English')
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Join' })).not.toBeInTheDocument()
  })

  it('says when the person asked too often', async () => {
    mockSignedInServer({ post: { [PREVIEW_URL]: errorResult(429, 'RATE_LIMITED') } })
    openJoin()

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries')
  })

  it('offers a retry only for a failure that is not the link’s fault', async () => {
    mockSignedInServer({ post: { [PREVIEW_URL]: errorResult(500, 'INTERNAL_ERROR') } })
    openJoin()

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it.each([
    ['ALREADY_MEMBER', 'already in this household'],
    ['HOUSEHOLD_FULL', 'This household is full'],
    ['TOO_MANY_HOUSEHOLDS', 'most households you can be in'],
    ['RATE_LIMITED', 'Too many tries'],
    ['INVITE_NOT_FOUND', 'not valid any more'],
  ])('explains a refused join (%s)', async (code, message) => {
    mockSignedInServer({ post: { [ACCEPT_URL]: errorResult(409, code, 'Raw English') } })
    const { user } = openJoin()

    await user.click(await screen.findByRole('button', { name: 'Join' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expect(alert).not.toHaveTextContent('Raw English')
  })

  it('links to the household when the person is already in it', async () => {
    mockSignedInServer({ post: { [ACCEPT_URL]: errorResult(409, 'ALREADY_MEMBER') } })
    const { user } = openJoin()

    await user.click(await screen.findByRole('button', { name: 'Join' }))

    const link = await screen.findByRole('link', { name: 'Open the household' })
    expect(link).toHaveAttribute('href', '/households')
    expect(screen.queryByRole('button', { name: 'Join' })).not.toBeInTheDocument()
  })
})

describe('join link through signing in, registering and the first-time setup', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  /** A server that knows whether anyone is signed in and whether setup is done. */
  function mockAccountServer({ needsSetup = false }: { needsSetup?: boolean } = {}) {
    let current: typeof testUser | null = null
    const setUser = (needs: boolean) => {
      current = { ...testUser, needs_setup: needs }
      return current
    }
    return mockApi({
      get: {
        '/api/v1/auth/me': (): MockResult => (current ? okResult(current) : notAuthenticated()),
        '/api/v1/health': healthy(),
        '/api/v1/households': okResult(pageOf([makeHousehold()])),
      },
      post: {
        [LOGIN_URL]: () => okResult(setUser(needsSetup)),
        [REGISTER_URL]: () => okResult(setUser(needsSetup), 201),
        [SETUP_COMPLETE_URL]: (): MockResult => {
          current = { ...testUser, needs_setup: false }
          return okResult(current)
        },
        [PREVIEW_URL]: okResult(PREVIEW),
      },
    })
  }

  it('keeps the fragment through the sign-in page and lands on the invite', async () => {
    const { postSpy } = mockAccountServer()
    const { user, router } = openJoin()

    await screen.findByRole('heading', { name: 'Sign in' })
    expect(router.state.location.state).toEqual({ from: JOIN_PATH })
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct horse')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Our flat')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/households/join')
    expect(router.state.location.hash).toBe('#tok-123')
    expect(postSpy).toHaveBeenCalledWith(PREVIEW_URL, { body: { token: 'tok-123' } })
  })

  it('keeps the invite when the person goes from sign-in to creating an account', async () => {
    mockAccountServer()
    const { user, router } = openJoin()

    await user.click(await screen.findByRole('link', { name: 'Create an account' }))
    await screen.findByRole('heading', { name: 'Create an account' })
    expect(router.state.location.state).toEqual({ from: JOIN_PATH })
    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace')
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'long enough')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Our flat')).toBeInTheDocument()
    expect(router.state.location.hash).toBe('#tok-123')
  })

  it('keeps the invite through the first-time setup of a new account', async () => {
    const { postSpy } = mockAccountServer({ needsSetup: true })
    const { user, router } = openJoin()

    await user.click(await screen.findByRole('link', { name: 'Create an account' }))
    await user.type(await screen.findByLabelText('Name'), 'Ada Lovelace')
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'long enough')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    // The setup comes first; the invite is not looked at yet.
    await screen.findByRole('heading', { name: 'Welcome to Hesapça!' })
    expect(router.state.location.pathname).toBe('/setup')
    expect(postSpy).not.toHaveBeenCalledWith(PREVIEW_URL, expect.anything())

    // Skipping the setup finishes it, and the person lands on the invite.
    await user.click(screen.getByRole('button', { name: /Skip setup/ }))
    expect(await screen.findByText('Our flat')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/households/join')
    expect(router.state.location.hash).toBe('#tok-123')
  })

  it('keeps the invite through the setup when stepping through it', async () => {
    mockAccountServer({ needsSetup: true })
    const { user, router } = openJoin()

    await user.type(await screen.findByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct horse')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.click(await screen.findByRole('button', { name: 'Get started' }))
    await screen.findByText(/Step 1 of/)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText(/Step 2 of/)
    expect(within(document.body).getByText(/Step 2 of/)).toBeInTheDocument()
    expect(router.state.location.state).toMatchObject({ from: JOIN_PATH })
  })
})
