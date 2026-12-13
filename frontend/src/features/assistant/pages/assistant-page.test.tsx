import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  callsTo,
  errorResult,
  healthy,
  mockApi,
  type MockResult,
  okResult,
  testUser,
} from '@/test/api-mock'
import { renderApp } from '@/test/render'

const STATUS_URL = '/api/v1/ai/status'
const MESSAGES_URL = '/api/v1/assistant/messages'
const EXAMPLE = 'How much did I spend on food this month?'

type Handler = MockResult | ((init: unknown) => MockResult | Promise<MockResult>)

function status(isEnabled: boolean, isAvailable = true) {
  return { is_available: isAvailable, is_enabled: isEnabled, used_today: 0, daily_limit: 50 }
}

function open(aiStatus: MockResult, answer?: Handler) {
  const spies = mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [STATUS_URL]: aiStatus,
    },
    post: answer ? { [MESSAGES_URL]: answer } : {},
  })
  renderApp('/assistant')
  return spies
}

async function openChat(answer: Handler) {
  const spies = open(okResult(status(true)), answer)
  await screen.findByRole('textbox', { name: 'Your question' })
  return spies
}

function sentBodies(spies: { postSpy: { mock: { calls: unknown[][] } } }) {
  return callsTo(spies.postSpy, MESSAGES_URL).map(([, init]) => (init as { body: unknown }).body)
}

describe('Assistant page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('explains how to turn AI on, with a link to Settings', async () => {
    open(okResult(status(false)))

    expect(await screen.findByText('AI features are off')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Settings' })).toHaveAttribute('href', '/settings')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Assistant' })).not.toBeInTheDocument()
  })

  it('says so when the server has no AI', async () => {
    open(okResult(status(false, false)))

    expect(await screen.findByText('AI features are not available right now.')).toBeInTheDocument()
  })

  it('offers to try again when the setting cannot be loaded', async () => {
    open(errorResult(500, 'INTERNAL_ERROR'))

    expect(
      await screen.findByText('Could not check whether AI features are on.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('shows the sidebar item only while AI is on', async () => {
    open(okResult(status(true)))

    expect(await screen.findByRole('link', { name: 'Assistant' })).toHaveAttribute(
      'href',
      '/assistant',
    )
  })

  it('starts with example questions and a note that AI can make mistakes', async () => {
    await openChat(okResult({ answer: 'x' }))

    expect(screen.getAllByRole('button', { name: /\?$/ })).toHaveLength(4)
    expect(screen.getByText(/AI can make mistakes/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New conversation' })).not.toBeInTheDocument()
  })

  it('sends an example question and shows the answer as plain text', async () => {
    const spies = await openChat(okResult({ answer: 'You spent <b>80.00 USD</b>.\nSecond line' }))

    await userEvent.click(screen.getByRole('button', { name: EXAMPLE }))

    const log = screen.getByRole('log', { name: 'Conversation' })
    expect(await within(log).findByText(/You spent <b>80.00 USD<\/b>\./)).toBeInTheDocument()
    expect(log.querySelector('b')).toBeNull()
    expect(within(log).getByText(EXAMPLE)).toBeInTheDocument()
    expect(sentBodies(spies)).toEqual([{ language: 'en', question: EXAMPLE, history: [] }])
  })

  it('sends Enter, keeps Shift+Enter as a new line, and sends the conversation so far', async () => {
    let call = 0
    const spies = await openChat(() => okResult({ answer: `answer ${String(++call)}` }))
    const box = screen.getByRole('textbox', { name: 'Your question' })

    await userEvent.type(box, 'first{Shift>}{Enter}{/Shift}line two')
    expect(box).toHaveValue('first\nline two')
    await userEvent.type(box, '{Enter}')
    await screen.findByText('answer 1')
    expect(box).toHaveValue('')

    await userEvent.type(box, 'and now?{Enter}')
    await screen.findByText('answer 2')

    expect(sentBodies(spies)).toEqual([
      { language: 'en', question: 'first\nline two', history: [] },
      {
        language: 'en',
        question: 'and now?',
        history: [
          { role: 'user', text: 'first\nline two' },
          { role: 'assistant', text: 'answer 1' },
        ],
      },
    ])
  })

  it('does not send an empty question', async () => {
    await openChat(okResult({ answer: 'x' }))

    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: 'Your question' }), '   {Enter}')

    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(screen.queryByRole('log')).not.toBeInTheDocument()
  })

  it('shows that it is thinking while it waits', async () => {
    let finish: (result: MockResult) => void = () => undefined
    await openChat(
      () =>
        new Promise<MockResult>((resolve) => {
          finish = resolve
        }),
    )

    await userEvent.type(screen.getByRole('textbox', { name: 'Your question' }), 'Hi{Enter}')

    expect(await screen.findByText('Thinking…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    finish(okResult({ answer: 'Hello' }))
    expect(await screen.findByText('Hello')).toBeInTheDocument()
    expect(screen.queryByText('Thinking…')).not.toBeInTheDocument()
  })

  it('keeps the question when it fails and sends it again', async () => {
    let call = 0
    const spies = await openChat(() =>
      ++call === 1 ? errorResult(503, 'AI_BUSY') : okResult({ answer: 'Now it works' }),
    )

    await userEvent.type(screen.getByRole('textbox', { name: 'Your question' }), 'Hello?{Enter}')

    expect(await screen.findByText(/The AI is busy right now/)).toBeInTheDocument()
    const log = screen.getByRole('log')
    expect(within(log).getByText('Hello?')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Send again' }))

    expect(await screen.findByText('Now it works')).toBeInTheDocument()
    expect(within(log).getAllByText('Hello?')).toHaveLength(1)
    expect(screen.queryByText(/The AI is busy right now/)).not.toBeInTheDocument()
    expect(sentBodies(spies)).toEqual([
      { language: 'en', question: 'Hello?', history: [] },
      { language: 'en', question: 'Hello?', history: [] },
    ])
  })

  it('starts over with a new conversation', async () => {
    const spies = await openChat(okResult({ answer: 'An answer' }))
    await userEvent.click(screen.getByRole('button', { name: EXAMPLE }))
    await screen.findByText('An answer')

    await userEvent.click(screen.getByRole('button', { name: 'New conversation' }))

    expect(screen.queryByRole('log')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /\?$/ })).toHaveLength(4)
    await userEvent.type(screen.getByRole('textbox', { name: 'Your question' }), 'Again{Enter}')
    await waitFor(() => {
      expect(sentBodies(spies)).toHaveLength(2)
    })
    expect(sentBodies(spies)[1]).toEqual({ language: 'en', question: 'Again', history: [] })
  })

  it('forgets an answer that arrives after a new conversation was started', async () => {
    let finish: (result: MockResult) => void = () => undefined
    await openChat(
      () =>
        new Promise<MockResult>((resolve) => {
          finish = resolve
        }),
    )
    await userEvent.click(screen.getByRole('button', { name: EXAMPLE }))
    await screen.findByText('Thinking…')

    await userEvent.click(screen.getByRole('button', { name: 'New conversation' }))
    finish(okResult({ answer: 'Too late' }))

    await waitFor(() => {
      expect(screen.queryByText('Too late')).not.toBeInTheDocument()
    })
    expect(screen.queryByRole('log')).not.toBeInTheDocument()
  })
})
