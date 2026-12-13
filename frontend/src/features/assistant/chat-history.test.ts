import {
  type ChatMessage,
  HISTORY_SENT_MESSAGES,
  HISTORY_TEXT_MAX_LENGTH,
  toRequestHistory,
} from './chat-history'

function message(id: number, text = `message ${String(id)}`): ChatMessage {
  return { id, role: id % 2 === 0 ? 'user' : 'assistant', text }
}

describe('toRequestHistory', () => {
  it('sends nothing for a new conversation', () => {
    expect(toRequestHistory([])).toEqual([])
  })

  it('keeps only roles and text', () => {
    expect(toRequestHistory([message(0)])).toEqual([{ role: 'user', text: 'message 0' }])
  })

  it('sends only the newest messages', () => {
    const all = Array.from({ length: 15 }, (_, index) => message(index))

    const sent = toRequestHistory(all)

    expect(sent).toHaveLength(HISTORY_SENT_MESSAGES)
    expect(sent[0]?.text).toBe('message 5')
    expect(sent.at(-1)?.text).toBe('message 14')
  })

  it('cuts a long answer to what the server accepts', () => {
    const sent = toRequestHistory([message(1, 'x'.repeat(HISTORY_TEXT_MAX_LENGTH + 50))])

    expect(sent[0]?.text).toHaveLength(HISTORY_TEXT_MAX_LENGTH)
  })
})
