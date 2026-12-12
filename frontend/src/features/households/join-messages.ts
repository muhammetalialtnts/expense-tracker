import type { Translation } from '@/i18n/types'

const en = {
  title: 'Join a household',
  checking: 'Checking the invite',
  missing: 'This page needs an invite link. Ask the person who invited you to send the link again.',
  invalid:
    'This invite link is not valid any more. It may have expired or been used already. Ask for a new one.',
  invitedBy: (name: string) => `${name} invited you to join`,
  privacy:
    'Members see only the expenses split with the household, never each other’s accounts or other transactions.',
  join: 'Join',
  joining: 'Joining…',
  notNow: 'Not now',
  joinedToast: 'You joined the household.',
  alreadyMember: 'You are already in this household.',
  openHousehold: 'Open the household',
  full: 'This household is full, so you can’t join it. Ask the others to make room.',
  tooMany: 'You are already in the most households you can be in (20). Leave one to join another.',
  rateLimited: 'Too many tries. Wait a minute and open the link again.',
  back: 'Go to my households',
}

const tr: Translation<typeof en> = {
  title: 'Eve katıl',
  checking: 'Davet kontrol ediliyor',
  missing:
    'Bu sayfa için bir davet bağlantısı gerek. Seni davet eden kişiden bağlantıyı tekrar göndermesini iste.',
  invalid:
    'Bu davet bağlantısı artık geçerli değil. Süresi dolmuş ya da kullanılmış olabilir. Yenisini iste.',
  invitedBy: (name) => `Seni eve katılmaya çağıran: ${name}`,
  privacy:
    'Üyeler yalnızca eve paylaşılan harcamaları görür. Birbirlerinin hesaplarını ya da diğer işlemlerini görmez.',
  join: 'Katıl',
  joining: 'Katılıyor…',
  notNow: 'Şimdi değil',
  joinedToast: 'Eve katıldın.',
  alreadyMember: 'Zaten bu evdesin.',
  openHousehold: 'Evi aç',
  full: 'Bu ev dolu, katılamazsın. Diğerlerinden yer açmalarını iste.',
  tooMany: 'Olabileceğin en fazla sayıda evdesin (20). Başka birine katılmak için birinden ayrıl.',
  rateLimited: 'Çok fazla deneme yapıldı. Bir dakika bekleyip bağlantıyı tekrar aç.',
  back: 'Evlerime git',
}

export const joinMessages = { en, tr }
