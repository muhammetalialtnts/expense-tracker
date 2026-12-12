export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: number
  role: ChatRole
  text: string
}

/** The server keeps no conversation: what it may use is the newest messages, each kept short. */
export const HISTORY_SENT_MESSAGES = 10
export const HISTORY_TEXT_MAX_LENGTH = 4000
export const QUESTION_MAX_LENGTH = 500

/** The messages to send along with a new question. */
export function toRequestHistory(
  messages: readonly ChatMessage[],
): { role: ChatRole; text: string }[] {
  return messages.slice(-HISTORY_SENT_MESSAGES).map(({ role, text }) => ({
    role,
    text: text.slice(0, HISTORY_TEXT_MAX_LENGTH),
  }))
}
