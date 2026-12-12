import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { AppProviders } from '@/app-providers'
import { errorResult, mockApi, type MockResult, noContentResult, okResult } from '@/test/api-mock'
import { createTestQueryClient } from '@/test/render'

import type { Receipt } from '../api'
import { MAX_RECEIPT_BYTES } from '../receipt-files'
import { ReceiptsSection } from './receipts-section'

const TRANSACTION_ID = '00000000-0000-4000-8000-000000000100'
const LIST_URL = '/api/v1/transactions/{transaction_id}/receipts'
const ONE_URL = '/api/v1/transactions/{transaction_id}/receipts/{receipt_id}'

function makeReceipt(n: number, overrides: Partial<Receipt> = {}): Receipt {
  return {
    id: `00000000-0000-4000-8000-0000000002${String(n).padStart(2, '0')}`,
    transaction_id: TRANSACTION_ID,
    file_name: `receipt-${String(n)}.jpg`,
    content_type: 'image/jpeg',
    size_bytes: 340 * 1024,
    created_at: '2026-03-02T10:00:00Z',
    ...overrides,
  }
}

function renderSection() {
  const queryClient = createTestQueryClient()
  render(
    <AppProviders queryClient={queryClient}>
      <ReceiptsSection transactionId={TRANSACTION_ID} />
    </AppProviders>,
  )
  return queryClient
}

function file(name: string, type: string, size = 100) {
  return new File([new Uint8Array(size)], name, { type })
}

function fileBlob(type: string): MockResult {
  return { data: new Blob(['x'], { type }), response: new Response(null, { status: 200 }) }
}

const createObjectURL = vi.fn(() => 'blob:receipt')
const revokeObjectURL = vi.fn()

beforeEach(() => {
  createObjectURL.mockClear()
  revokeObjectURL.mockClear()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ReceiptsSection', () => {
  it('lists the receipts with their sizes', async () => {
    mockApi({
      get: {
        [LIST_URL]: okResult([
          makeReceipt(1),
          makeReceipt(2, { content_type: 'application/pdf', file_name: 'bill.pdf' }),
        ]),
      },
    })

    renderSection()

    expect(await screen.findByRole('button', { name: 'View receipt-1.jpg' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'View bill.pdf' })).toBeInTheDocument()
    expect(screen.getAllByText('340 KB')).toHaveLength(2)
  })

  it('says when there are no receipts', async () => {
    mockApi({ get: { [LIST_URL]: okResult([]) } })

    renderSection()

    expect(await screen.findByText('No receipts yet.')).toBeInTheDocument()
    expect(screen.getByText(/up to 10 MB each/)).toBeInTheDocument()
  })

  it('shows an error when the list cannot be loaded, and does not offer uploads', async () => {
    mockApi({ get: { [LIST_URL]: errorResult(500, 'INTERNAL_ERROR') } })

    renderSection()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the receipts.')
    expect(screen.getByRole('button', { name: 'Add receipt' })).toBeDisabled()
  })

  it('uploads the chosen file as the request body, then shows the refreshed list', async () => {
    let receipts: Receipt[] = []
    const { postSpy } = mockApi({
      get: { [LIST_URL]: () => okResult(receipts) },
      post: {
        [LIST_URL]: () => {
          receipts = [makeReceipt(1)]
          return okResult(receipts[0], 201)
        },
      },
    })
    const user = userEvent.setup()
    renderSection()
    await screen.findByText('No receipts yet.')
    const lunch = file('lunch.jpg', 'image/jpeg')

    await user.upload(screen.getByLabelText('Choose receipt files'), lunch)

    expect(await screen.findByRole('button', { name: 'View receipt-1.jpg' })).toBeInTheDocument()
    expect(await screen.findByText('Receipt added.')).toBeInTheDocument()
    const init: unknown = postSpy.mock.calls[0]?.[1]
    expect(init).toMatchObject({
      params: { path: { transaction_id: TRANSACTION_ID }, query: { file_name: 'lunch.jpg' } },
      headers: { 'Content-Type': 'image/jpeg' },
    })
    const serialized = (init as { bodySerializer: () => unknown }).bodySerializer()
    expect(serialized).toBe(lunch)
  })

  it('refuses files of the wrong type, empty files and big files before uploading', async () => {
    const { postSpy } = mockApi({ get: { [LIST_URL]: okResult([]) } })
    const user = userEvent.setup({ applyAccept: false })
    renderSection()
    await screen.findByText('No receipts yet.')

    await user.upload(screen.getByLabelText('Choose receipt files'), [
      file('animation.gif', 'image/gif'),
      file('nothing.jpg', 'image/jpeg', 0),
      file('huge.jpg', 'image/jpeg', MAX_RECEIPT_BYTES + 1),
    ])

    expect(
      await screen.findByText('animation.gif is not a JPG, PNG, WebP or PDF file.'),
    ).toBeInTheDocument()
    expect(screen.getByText('nothing.jpg is empty.')).toBeInTheDocument()
    expect(screen.getByText('huge.jpg is bigger than 10 MB.')).toBeInTheDocument()
    expect(postSpy).not.toHaveBeenCalled()
  })

  it('names the file the server refused and keeps going with the others', async () => {
    const { postSpy } = mockApi({
      get: { [LIST_URL]: okResult([]) },
      post: {
        [LIST_URL]: (init) => {
          const { query } = (init as { params: { query: { file_name: string } } }).params
          return query.file_name === 'fake.jpg'
            ? errorResult(415, 'RECEIPT_TYPE_NOT_SUPPORTED')
            : okResult(makeReceipt(1), 201)
        },
      },
    })
    const user = userEvent.setup()
    renderSection()
    await screen.findByText('No receipts yet.')

    await user.upload(screen.getByLabelText('Choose receipt files'), [
      file('fake.jpg', 'image/jpeg'),
      file('real.jpg', 'image/jpeg'),
    ])

    expect(
      await screen.findByText(
        'fake.jpg was not added. Only JPG, PNG, WebP and PDF files can be added.',
      ),
    ).toBeInTheDocument()
    expect(await screen.findByText('Receipt added.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledTimes(2)
  })

  it('stops at five receipts', async () => {
    const five = [1, 2, 3, 4, 5].map((n) => makeReceipt(n))
    mockApi({ get: { [LIST_URL]: okResult(five) } })

    renderSection()

    expect(await screen.findByText(/already has 5 receipts/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add receipt' })).toBeDisabled()
  })

  it('shows a picture in a dialog and releases its temporary URL when closed', async () => {
    mockApi({
      get: { [LIST_URL]: okResult([makeReceipt(1)]), [ONE_URL]: fileBlob('image/jpeg') },
    })
    const user = userEvent.setup()
    renderSection()

    await user.click(await screen.findByRole('button', { name: 'View receipt-1.jpg' }))

    const dialog = await screen.findByRole('dialog', { name: 'receipt-1.jpg' })
    expect(await within(dialog).findByRole('img', { name: 'receipt-1.jpg' })).toHaveAttribute(
      'src',
      'blob:receipt',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:receipt')
  })

  it('opens a PDF through links to a temporary URL', async () => {
    mockApi({
      get: {
        [LIST_URL]: okResult([
          makeReceipt(1, { file_name: 'bill.pdf', content_type: 'application/pdf' }),
        ]),
        [ONE_URL]: fileBlob('application/pdf'),
      },
    })
    const user = userEvent.setup()
    renderSection()

    await user.click(await screen.findByRole('button', { name: 'View bill.pdf' }))

    const open = await screen.findByRole('link', { name: 'Open PDF' })
    expect(open).toHaveAttribute('href', 'blob:receipt')
    expect(open).toHaveAttribute('target', '_blank')
    expect(open).toHaveAttribute('rel', expect.stringContaining('noopener'))
    expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute('download', 'bill.pdf')
  })

  it('says when the file cannot be loaded', async () => {
    mockApi({
      get: {
        [LIST_URL]: okResult([makeReceipt(1)]),
        [ONE_URL]: errorResult(404, 'RECEIPT_FILE_MISSING'),
      },
    })
    const user = userEvent.setup()
    renderSection()

    await user.click(await screen.findByRole('button', { name: 'View receipt-1.jpg' }))

    expect(await screen.findByText('Could not load the file.')).toBeInTheDocument()
  })

  it('asks before deleting, and deletes only after confirming', async () => {
    let receipts = [makeReceipt(1), makeReceipt(2)]
    const { deleteSpy } = mockApi({
      get: { [LIST_URL]: () => okResult(receipts) },
      delete: {
        [ONE_URL]: () => {
          receipts = [makeReceipt(2)]
          return noContentResult()
        },
      },
    })
    const user = userEvent.setup()
    renderSection()

    await user.click(await screen.findByRole('button', { name: 'Delete receipt-1.jpg' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete this receipt?' })
    expect(deleteSpy).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'View receipt-1.jpg' })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: 'View receipt-2.jpg' })).toBeInTheDocument()
    expect(deleteSpy).toHaveBeenCalledTimes(1)
  })

  it('keeps the dialog open and explains a failed delete', async () => {
    mockApi({
      get: { [LIST_URL]: okResult([makeReceipt(1)]) },
      delete: { [ONE_URL]: errorResult(404, 'RECEIPT_NOT_FOUND') },
    })
    const user = userEvent.setup()
    renderSection()

    await user.click(await screen.findByRole('button', { name: 'Delete receipt-1.jpg' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await within(dialog).findByText('This receipt no longer exists.')).toBeInTheDocument()
  })
})
