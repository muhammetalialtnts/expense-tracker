import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { meQueryKey } from '@/features/auth/api'
import {
  errorResult,
  healthy,
  mockApi,
  mockSignedIn,
  noContentResult,
  notAuthenticated,
  okResult,
  testUser,
} from '@/test/api-mock'
import { renderApp } from '@/test/render'

const ME_URL = '/api/v1/me'

async function openDeleteDialog() {
  const user = userEvent.setup()
  const rendered = renderApp('/settings')
  await screen.findByRole('heading', { level: 1, name: 'Settings' })
  await user.click(screen.getByRole('button', { name: 'Delete account' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Delete your account?' })
  return { user, dialog, ...rendered }
}

async function confirmWith(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  password: string,
) {
  await user.type(within(dialog).getByLabelText('Password'), password)
  await user.click(within(dialog).getByRole('button', { name: 'Delete account' }))
}

describe('delete account dialog', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('says that households keep the person’s name and shared expenses', async () => {
    mockSignedIn()
    const { dialog } = await openDeleteDialog()

    expect(dialog).toHaveTextContent(
      'Households you are in keep your name and the expenses you shared',
    )
  })

  it('requires the password before calling the API', async () => {
    const { deleteSpy } = mockSignedIn()
    const { user, dialog } = await openDeleteDialog()

    expect(within(dialog).getByLabelText('Password')).toHaveAttribute(
      'autocomplete',
      'current-password',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }))

    expect(await within(dialog).findByText('Enter your password.')).toBeInTheDocument()
    expect(deleteSpy).not.toHaveBeenCalled()
  })

  it('keeps the dialog open and flags a wrong password', async () => {
    mockSignedIn({}, { delete: { [ME_URL]: errorResult(400, 'INVALID_PASSWORD') } })
    const { user, dialog, router } = await openDeleteDialog()

    await confirmWith(user, dialog, 'wrong password')

    expect(await within(dialog).findByText('Password is incorrect.')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true')
    expect(router.state.location.pathname).toBe('/settings')
  })

  it('clears the password when cancelled', async () => {
    mockSignedIn()
    const { user, dialog } = await openDeleteDialog()

    await user.type(within(dialog).getByLabelText('Password'), 'secret password')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    const reopened = await screen.findByRole('alertdialog')
    expect(within(reopened).getByLabelText('Password')).toHaveValue('')
  })

  it('deletes the account, forgets the session and goes to /login', async () => {
    let hasAccount = true
    const { deleteSpy } = mockApi({
      get: {
        '/api/v1/auth/me': () => (hasAccount ? okResult(testUser) : notAuthenticated()),
        '/api/v1/health': healthy(),
      },
      delete: {
        [ME_URL]: () => {
          hasAccount = false
          return noContentResult()
        },
      },
    })
    const { user, dialog, router, queryClient } = await openDeleteDialog()

    await confirmWith(user, dialog, 'correct password')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(await screen.findByText('Your account has been deleted.')).toBeInTheDocument()
    expect(deleteSpy).toHaveBeenCalledWith(ME_URL, { body: { password: 'correct password' } })
    expect(queryClient.getQueryData(meQueryKey)).toBeNull()
  })
})
