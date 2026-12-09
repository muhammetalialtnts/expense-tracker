import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { errorResult, mockSignedIn, noContentResult } from '@/test/api-mock'
import { renderApp } from '@/test/render'

const PASSWORD_URL = '/api/v1/me/password'

async function openSettings() {
  const user = userEvent.setup()
  renderApp('/settings')
  await screen.findByRole('heading', { level: 1, name: 'Settings' })
  return user
}

async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  { current = 'old password', next = 'new password' } = {},
) {
  await user.type(screen.getByLabelText('Current password'), current)
  await user.type(screen.getByLabelText('New password'), next)
  await user.click(screen.getByRole('button', { name: 'Change password' }))
}

describe('change password form', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('labels the fields for password managers', async () => {
    mockSignedIn()
    await openSettings()

    expect(screen.getByLabelText('Current password')).toHaveAttribute(
      'autocomplete',
      'current-password',
    )
    const newPassword = screen.getByLabelText('New password')
    expect(newPassword).toHaveAttribute('autocomplete', 'new-password')
    expect(newPassword).toHaveAccessibleDescription('At least 8 characters.')
  })

  it('rejects a short new password without calling the API', async () => {
    const { postSpy } = mockSignedIn()
    const user = await openSettings()

    await fillAndSubmit(user, { next: 'short' })

    expect(await screen.findByText('Password must be at least 8 characters.')).toBeInTheDocument()
    expect(postSpy).not.toHaveBeenCalled()
  })

  it('changes the password, confirms with a toast and clears the form', async () => {
    const { postSpy } = mockSignedIn({ [PASSWORD_URL]: noContentResult() })
    const user = await openSettings()

    await fillAndSubmit(user)

    expect(
      await screen.findByText('Password changed. Your other devices were signed out.'),
    ).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(PASSWORD_URL, {
      body: { current_password: 'old password', new_password: 'new password' },
    })
    expect(screen.getByLabelText('Current password')).toHaveValue('')
    expect(screen.getByLabelText('New password')).toHaveValue('')
  })

  it('shows a wrong current password on that field', async () => {
    mockSignedIn({ [PASSWORD_URL]: errorResult(400, 'INVALID_PASSWORD') })
    const user = await openSettings()

    await fillAndSubmit(user)

    expect(await screen.findByText('Current password is incorrect.')).toBeInTheDocument()
    const current = screen.getByLabelText('Current password')
    expect(current).toHaveAttribute('aria-invalid', 'true')
    expect(current).toHaveFocus()
  })

  it('shows rate limiting as a form message', async () => {
    mockSignedIn({ [PASSWORD_URL]: errorResult(429, 'RATE_LIMITED') })
    const user = await openSettings()

    await fillAndSubmit(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Please wait a minute and try again.',
    )
  })
})
