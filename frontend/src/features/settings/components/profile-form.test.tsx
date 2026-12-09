import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { meQueryKey } from '@/features/auth/api'
import { errorResult, mockSignedIn, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

const ME_URL = '/api/v1/me'

/** PATCH answers with the test user plus whatever was sent, like the backend. */
function patchEcho(init: unknown) {
  const { body } = init as { body: Record<string, string> }
  return okResult({ ...testUser, ...body })
}

async function openSettings() {
  const user = userEvent.setup()
  const rendered = renderApp('/settings')
  await screen.findByRole('heading', { level: 1, name: 'Settings' })
  return { user, ...rendered }
}

async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  fieldLabel: string,
  search: string,
  optionName: string,
) {
  await user.click(screen.getByRole('combobox', { name: fieldLabel }))
  await user.type(await screen.findByRole('combobox', { name: /^Search/ }), search)
  const listbox = screen.getByRole('listbox')
  await user.click(within(listbox).getByRole('option', { name: optionName }))
}

const saveButton = () => screen.getByRole('button', { name: 'Save changes' })

describe('profile form', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the saved profile and only enables saving after a change', async () => {
    mockSignedIn()
    await openSettings()

    expect(screen.getByLabelText('Name')).toHaveValue('Ada Lovelace')
    expect(screen.getByLabelText('Name')).toHaveAttribute('autocomplete', 'name')
    expect(screen.getByRole('combobox', { name: 'Default currency' })).toHaveTextContent(
      'EUR — Euro',
    )
    expect(screen.getByRole('combobox', { name: 'Time zone' })).toHaveTextContent('Europe/London')
    expect(saveButton()).toBeDisabled()
  })

  it('sends only the changed name and updates the header', async () => {
    const { patchSpy } = mockSignedIn({}, { patch: { [ME_URL]: patchEcho } })
    const { user, queryClient } = await openSettings()

    const name = screen.getByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'Grace Hopper')
    await user.click(saveButton())

    expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
    expect(patchSpy).toHaveBeenCalledWith(ME_URL, { body: { name: 'Grace Hopper' } })
    expect(queryClient.getQueryData(meQueryKey)).toMatchObject({ name: 'Grace Hopper' })
    expect(screen.getByRole('button', { name: 'User menu' })).toHaveTextContent('GH')
    expect(saveButton()).toBeDisabled()
  })

  it('rejects an empty name without calling the API', async () => {
    const { patchSpy } = mockSignedIn()
    const { user } = await openSettings()

    await user.clear(screen.getByLabelText('Name'))
    await user.click(saveButton())

    expect(await screen.findByText('Enter your name.')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(patchSpy).not.toHaveBeenCalled()
  })

  it('saves a currency picked from the searchable list', async () => {
    const { patchSpy } = mockSignedIn({}, { patch: { [ME_URL]: patchEcho } })
    const { user } = await openSettings()

    await chooseOption(user, 'Default currency', 'yen', 'JPY — Japanese Yen')
    expect(screen.getByRole('combobox', { name: 'Default currency' })).toHaveTextContent(
      'JPY — Japanese Yen',
    )
    await user.click(saveButton())

    expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
    expect(patchSpy).toHaveBeenCalledWith(ME_URL, { body: { default_currency: 'JPY' } })
  })

  it('finds a time zone by words and saves it', async () => {
    const { patchSpy } = mockSignedIn({}, { patch: { [ME_URL]: patchEcho } })
    const { user } = await openSettings()

    await chooseOption(user, 'Time zone', 'new york', 'America/New_York')
    await user.click(saveButton())

    expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
    expect(patchSpy).toHaveBeenCalledWith(ME_URL, { body: { timezone: 'America/New_York' } })
  })

  it('shows a backend validation error on its field', async () => {
    const details = [{ field: 'body.timezone', message: 'Unknown time zone' }]
    mockSignedIn(
      {},
      { patch: { [ME_URL]: errorResult(422, 'VALIDATION_ERROR', 'invalid', details) } },
    )
    const { user } = await openSettings()

    await chooseOption(user, 'Time zone', 'tokyo', 'Asia/Tokyo')
    await user.click(saveButton())

    expect(await screen.findByText('Unknown time zone')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Time zone' })).toHaveAccessibleDescription(
      'Decides when your days and months start. Unknown time zone',
    )
  })

  it('shows a network failure above the save button', async () => {
    mockSignedIn()
    const { user } = await openSettings()

    await user.type(screen.getByLabelText('Name'), ' Byron')
    await user.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not reach the server. Check your connection and try again.',
    )
  })
})
