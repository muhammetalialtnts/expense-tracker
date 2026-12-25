import type { Translation } from '@/i18n/types'

const en = {
  setting: {
    title: 'AI features',
    description: 'Optional help from Google’s AI, Gemini. The app works the same without it.',
    label: 'Use AI features',
    hint: 'Off until you turn it on. You can turn it off again at any time.',
    consent:
      'When you use an AI feature, what it needs is sent to Google: your question, the matching amounts, notes and followed products, or the receipt you picked. Searching in your own words sends all your transactions. Your password and email address are never sent. Google may use what it receives to improve its products, and people there may read it, so leave out anything private. Turn it on only if you agree and are 18 or older.',
    mistakes: 'AI can make mistakes. It only suggests; nothing is saved until you confirm.',
    usage: (used: string, limit: string) => `Used today: ${used} of ${limit}`,
    loadFailed: 'Could not load this setting.',
  },
  errors: {
    limitReached: 'You have used up today’s AI limit. It starts again tomorrow.',
    busy: 'The AI is busy right now. Please try again in a few minutes.',
    disabled: 'AI features are off. You can turn them on in Settings.',
    unavailable: 'AI features are not available right now.',
    failed: 'The AI could not answer. Please try again.',
  },
}

const tr: Translation<typeof en> = {
  setting: {
    title: 'Yapay zekâ özellikleri',
    description:
      'Google’ın yapay zekâsı Gemini’den isteğe bağlı yardım. Uygulama onsuz da aynı şekilde çalışır.',
    label: 'Yapay zekâ özelliklerini kullan',
    hint: 'Sen açana kadar kapalıdır. İstediğin zaman yeniden kapatabilirsin.',
    consent:
      'Bir yapay zekâ özelliğini kullandığında gereken bilgiler Google’a gönderilir: yazdığın soru, ilgili tutarlar, notlar ve takip ettiğin ürünler ya da seçtiğin fiş. Kendi cümlenle arama yaptığında tüm işlemlerin gönderilir. Şifren ve e-posta adresin hiçbir zaman gönderilmez. Google aldığı bilgileri ürünlerini geliştirmek için kullanabilir ve orada çalışan insanlar okuyabilir; bu yüzden özel bilgilerini kullanma. Yalnızca bunu kabul ediyorsan ve 18 yaşından büyüksen aç.',
    mistakes:
      'Yapay zekâ hata yapabilir. Yalnızca öneride bulunur; sen onaylamadan hiçbir şey kaydedilmez.',
    usage: (used, limit) => `Bugünkü kullanım: ${used} / ${limit}`,
    loadFailed: 'Bu ayar yüklenemedi.',
  },
  errors: {
    limitReached: 'Bugünkü yapay zekâ hakkın doldu. Yarın yeniden başlar.',
    busy: 'Yapay zekâ şu anda yoğun. Lütfen birkaç dakika sonra tekrar dene.',
    disabled: 'Yapay zekâ özellikleri kapalı. Ayarlar’dan açabilirsin.',
    unavailable: 'Yapay zekâ özellikleri şu anda kullanılamıyor.',
    failed: 'Yapay zekâ yanıt veremedi. Lütfen tekrar dene.',
  },
}

export const aiMessages = { en, tr }
