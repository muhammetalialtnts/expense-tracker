import type { Translation } from '@/i18n/types'

const en = {
  title: 'Assistant',
  description: 'Ask about your money in your own words. It looks up your numbers to answer.',
  conversationLabel: 'Conversation',
  empty: {
    title: 'Ask about your money',
    description: 'Try one of these, or write your own question.',
    examples: [
      'How much did I spend on food this month?',
      'Why did I spend more this month than last month?',
      'Which subscriptions cost me the most?',
      'How are my budgets doing?',
      'Did any product I follow get cheaper?',
    ],
  },
  roles: { user: 'You', assistant: 'Assistant' },
  thinking: 'Thinking…',
  retry: 'Send again',
  newConversation: 'New conversation',
  input: {
    label: 'Your question',
    placeholder: 'Ask a question',
    send: 'Send',
    hint: 'Enter sends. Shift and Enter start a new line.',
  },
  mistakes: 'AI can make mistakes. Check important amounts in your transactions.',
  summary: {
    title: 'Monthly summary',
    description: 'What changed in a month, in a few sentences written by AI.',
    write: 'Write summary',
    writeAgain: 'Write again',
    writing: 'Writing…',
    writtenAt: (time: string) => `Written on ${time}.`,
    mistakes: 'AI can make mistakes.',
    nothing: 'There are no income or expenses in this month to summarize.',
    loadFailed: 'Could not load the summary.',
  },
  off: {
    title: 'AI features are off',
    description: 'The assistant needs AI features. Turn them on in Settings first.',
    unavailable: 'AI features are not available right now.',
    settings: 'Open Settings',
    loadFailed: 'Could not check whether AI features are on.',
  },
}

const tr: Translation<typeof en> = {
  title: 'Asistan',
  description: 'Paranla ilgili sorularını kendi cümlelerinle sor. Cevap için rakamlarına bakar.',
  conversationLabel: 'Sohbet',
  empty: {
    title: 'Paranla ilgili bir şey sor',
    description: 'Bunlardan birini dene ya da kendi sorunu yaz.',
    examples: [
      'Bu ay yemeğe ne kadar harcadım?',
      'Bu ay neden geçen aydan fazla harcadım?',
      'En pahalı aboneliklerim hangileri?',
      'Bütçelerim nasıl gidiyor?',
      'Takip ettiğim ürünlerden ucuzlayan var mı?',
    ],
  },
  roles: { user: 'Sen', assistant: 'Asistan' },
  thinking: 'Düşünüyor…',
  retry: 'Tekrar gönder',
  newConversation: 'Yeni sohbet',
  input: {
    label: 'Sorunu yaz',
    placeholder: 'Bir soru sor',
    send: 'Gönder',
    hint: 'Enter gönderir. Shift ve Enter yeni satır açar.',
  },
  mistakes: 'Yapay zekâ hata yapabilir. Önemli tutarları işlemlerinden kontrol et.',
  summary: {
    title: 'Aylık özet',
    description: 'Bir ayda neler değişti? Yapay zekâ birkaç cümleyle yazar.',
    write: 'Özet yaz',
    writeAgain: 'Yeniden yaz',
    writing: 'Yazılıyor…',
    writtenAt: (time) => `Yazıldığı zaman: ${time}.`,
    mistakes: 'Yapay zekâ hata yapabilir.',
    nothing: 'Bu ayda özetlenecek gelir ya da gider yok.',
    loadFailed: 'Özet yüklenemedi.',
  },
  off: {
    title: 'Yapay zekâ özellikleri kapalı',
    description: 'Asistan için yapay zekâ özellikleri açık olmalı. Önce Ayarlar’dan aç.',
    unavailable: 'Yapay zekâ özellikleri şu anda kullanılamıyor.',
    settings: 'Ayarlar’ı aç',
    loadFailed: 'Yapay zekâ özelliklerinin açık olup olmadığı kontrol edilemedi.',
  },
}

export const assistantMessages = { en, tr }
