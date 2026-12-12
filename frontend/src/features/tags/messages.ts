import type { Translation } from '@/i18n/types'

const en = {
  label: 'Tags (optional)',
  add: 'Add a tag',
  searchPlaceholder: 'Search or type a new tag…',
  create: (name: string) => `Create “${name}”`,
  emptyHint: 'No tags yet. Type a name to create one.',
  noMatches: 'No other tag matches.',
  remove: (name: string) => `Remove tag ${name}`,
  limit: (max: number) => `Up to ${String(max)} tags.`,
  taken: 'You already have a tag with this name.',
  loadFailed: 'Could not load your tags.',
  filterLabel: 'Tag',
  allTags: 'All tags',
  manage: {
    button: 'Manage tags',
    title: 'Your tags',
    description: 'Rename or delete tags. Your transactions are never deleted.',
    empty: 'You have no tags yet. Add one when you create or edit a transaction.',
    loading: 'Loading tags',
    rename: (name: string) => `Rename tag ${name}`,
    newName: 'New name',
    save: 'Save',
    delete: (name: string) => `Delete tag ${name}`,
    renamedToast: 'Tag renamed.',
    deletedToast: 'Tag deleted.',
    deleteTitle: 'Delete this tag?',
    deleteDescription: (name: string) =>
      `“${name}” is removed from every transaction that has it. The transactions are kept.`,
  },
}

const tr: Translation<typeof en> = {
  label: 'Etiketler (isteğe bağlı)',
  add: 'Etiket ekle',
  searchPlaceholder: 'Ara ya da yeni etiket yaz…',
  create: (name) => `Oluştur: “${name}”`,
  emptyHint: 'Henüz etiket yok. Oluşturmak için bir ad yaz.',
  noMatches: 'Eşleşen başka etiket yok.',
  remove: (name) => `Etiketi kaldır: ${name}`,
  limit: (max) => `En fazla ${String(max)} etiket.`,
  taken: 'Bu adda bir etiketin zaten var.',
  loadFailed: 'Etiketlerin yüklenemedi.',
  filterLabel: 'Etiket',
  allTags: 'Tüm etiketler',
  manage: {
    button: 'Etiketleri yönet',
    title: 'Etiketlerin',
    description: 'Etiketleri yeniden adlandır ya da sil. İşlemlerin asla silinmez.',
    empty: 'Henüz etiketin yok. İşlem eklerken ya da düzenlerken ekleyebilirsin.',
    loading: 'Etiketler yükleniyor',
    rename: (name) => `Etiketi yeniden adlandır: ${name}`,
    newName: 'Yeni ad',
    save: 'Kaydet',
    delete: (name) => `Etiketi sil: ${name}`,
    renamedToast: 'Etiket yeniden adlandırıldı.',
    deletedToast: 'Etiket silindi.',
    deleteTitle: 'Bu etiket silinsin mi?',
    deleteDescription: (name) =>
      `“${name}” etiketi, onu taşıyan tüm işlemlerden kaldırılır. İşlemlerin kendisi silinmez.`,
  },
}

export const tagsMessages = { en, tr }
