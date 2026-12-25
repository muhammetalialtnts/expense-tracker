import type { Translation } from '@/i18n/types'

const en = {
  setting: {
    title: 'Email notifications',
    description: 'Get what the bell shows by email too, at most one email a day.',
    label: 'Send me emails',
    hint: 'Off until you turn it on. Every email has a link to turn them off.',
    privacy:
      'The emails can contain amounts and names from your account. They go through a mail service to your address.',
    waiting: (email: string) =>
      `We sent a link to ${email}. Open it to confirm that the address is yours. It works for 24 hours; look in the spam folder too.`,
    confirmed: (email: string) => `Emails go to ${email}.`,
    resend: 'Send the link again',
    resent: 'The link is on its way.',
    loadFailed: 'Could not load this setting.',
    ai: {
      label: 'Explain the news with AI',
      hint: 'For example, which expenses filled up a budget.',
      privacy:
        'When there is news about budgets or payments, your expenses of the last year, with the text of your receipts, can then be sent to Google in the morning by themselves. Google may use them to improve its products, and people there may read them.',
    },
  },
  confirm: {
    title: 'Confirm your address',
    description: 'You will get your notifications at this address.',
    action: 'Confirm address',
    done: 'Your address is confirmed. You can close this page.',
  },
  unsubscribe: {
    title: 'Turn emails off',
    description: 'You will no longer get notifications by email. The app still shows them.',
    action: 'Turn emails off',
    done: 'Emails are off. You can turn them on again in Settings.',
  },
  openApp: 'Open Hesapça',
  errors: {
    rateLimited: 'You asked for too many emails. Please try again in an hour.',
    unavailable: 'Emails are not available right now.',
    notSent: 'The email could not be sent. Please try again later.',
    badLink:
      'This link does not work any more. Open the newest email, or ask for a new one in Settings.',
    offline: 'Could not reach the server. Check your connection and try again.',
    failed: 'Something went wrong. Please try again.',
  },
}

const tr: Translation<typeof en> = {
  setting: {
    title: 'E-posta bildirimleri',
    description: 'Zilde görünenler e-postana da gelsin. Günde en fazla bir e-posta gönderilir.',
    label: 'Bana e-posta gönder',
    hint: 'Sen açana kadar kapalıdır. Her e-postada kapatma bağlantısı bulunur.',
    privacy:
      'E-postalarda hesabındaki tutarlar ve isimler yer alabilir. Bunlar bir e-posta servisi üzerinden adresine gider.',
    waiting: (email) =>
      `${email} adresine bir bağlantı gönderdik. Adresin sana ait olduğunu onaylamak için bağlantıyı aç. 24 saat geçerlidir; spam klasörüne de bak.`,
    confirmed: (email) => `E-postalar ${email} adresine gönderilir.`,
    resend: 'Bağlantıyı yeniden gönder',
    resent: 'Bağlantı yolda.',
    loadFailed: 'Bu ayar yüklenemedi.',
    ai: {
      label: 'Haberleri yapay zekâ açıklasın',
      hint: 'Örneğin bir bütçeyi hangi harcamaların doldurduğunu yazar.',
      privacy:
        'Açarsan bütçe veya ödeme haberi olan sabahlarda, son bir yıldaki harcamaların fişlerinin metniyle birlikte kendiliğinden Google’a gönderilebilir. Google bunları ürünlerini geliştirmek için kullanabilir ve orada çalışan insanlar okuyabilir.',
    },
  },
  confirm: {
    title: 'Adresini onayla',
    description: 'Bildirimlerin bu adrese gelecek.',
    action: 'Adresi onayla',
    done: 'Adresin onaylandı. Bu sayfayı kapatabilirsin.',
  },
  unsubscribe: {
    title: 'E-postaları kapat',
    description: 'Artık e-posta ile bildirim almayacaksın. Uygulamada görünmeye devam eder.',
    action: 'E-postaları kapat',
    done: 'E-postalar kapatıldı. Ayarlar’dan yeniden açabilirsin.',
  },
  openApp: 'Hesapça’yı aç',
  errors: {
    rateLimited: 'Çok fazla e-posta istedin. Lütfen bir saat sonra tekrar dene.',
    unavailable: 'E-postalar şu anda kullanılamıyor.',
    notSent: 'E-posta gönderilemedi. Lütfen daha sonra tekrar dene.',
    badLink: 'Bu bağlantı artık çalışmıyor. En yeni e-postayı aç ya da Ayarlar’dan yenisini iste.',
    offline: 'Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.',
    failed: 'Bir şeyler ters gitti. Lütfen tekrar dene.',
  },
}

export const emailSettingsMessages = { en, tr }
