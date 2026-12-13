import type { Translation } from '@/i18n/types'
import { env } from '@/lib/env'

const maxSize = `${String(env.receiptMaxMb)} MB`

const en = {
  title: 'Receipts',
  hint: `Photos or PDFs, up to ${maxSize} each, at most 5 per transaction.`,
  afterSaving: 'Save the transaction first, then you can add receipts to it.',
  loading: 'Loading receipts',
  loadFailed: 'Could not load the receipts.',
  empty: 'No receipts yet.',
  add: 'Add receipt',
  adding: 'Uploading…',
  fileInputLabel: 'Choose receipt files',
  limitReached: 'This transaction already has 5 receipts. Delete one to add another.',
  added: (count: number) => (count === 1 ? 'Receipt added.' : `${String(count)} receipts added.`),
  view: (name: string) => `View ${name}`,
  deleteLabel: (name: string) => `Delete ${name}`,
  problems: {
    empty: (name: string) => `${name} is empty.`,
    tooLarge: (name: string) => `${name} is bigger than ${maxSize}.`,
    wrongType: (name: string) => `${name} is not a JPG, PNG, WebP or PDF file.`,
    tooMany: (name: string) => `${name} was not added: a transaction can have at most 5 receipts.`,
    failed: (name: string, reason: string) => `${name} was not added. ${reason}`,
  },
  errors: {
    RECEIPT_TOO_LARGE: `The file is bigger than ${maxSize}.`,
    RECEIPT_EMPTY: 'The file is empty.',
    RECEIPT_TYPE_NOT_SUPPORTED: 'Only JPG, PNG, WebP and PDF files can be added.',
    TOO_MANY_RECEIPTS: 'A transaction can have at most 5 receipts.',
    TRANSACTION_NOT_FOUND: 'This transaction no longer exists.',
    RECEIPT_NOT_FOUND: 'This receipt no longer exists.',
    RECEIPT_FILE_MISSING: 'The file of this receipt is no longer available.',
  },
  viewer: {
    loading: 'Loading the file',
    loadFailed: 'Could not load the file.',
    openPdf: 'Open PDF',
    download: 'Download',
  },
  remove: {
    title: 'Delete this receipt?',
    description: (name: string) => `${name} will be deleted. This can’t be undone.`,
  },
}

const tr: Translation<typeof en> = {
  title: 'Fişler',
  hint: `Fotoğraf ya da PDF, her biri en fazla ${maxSize}. Bir işleme en fazla 5 fiş eklenir.`,
  afterSaving: 'Önce işlemi kaydet, sonra fiş ekleyebilirsin.',
  loading: 'Fişler yükleniyor',
  loadFailed: 'Fişler yüklenemedi.',
  empty: 'Henüz fiş yok.',
  add: 'Fiş ekle',
  adding: 'Yükleniyor…',
  fileInputLabel: 'Fiş dosyalarını seç',
  limitReached: 'Bu işlemde zaten 5 fiş var. Yenisini eklemek için birini sil.',
  added: (count) => (count === 1 ? 'Fiş eklendi.' : `${String(count)} fiş eklendi.`),
  view: (name) => `${name} dosyasını aç`,
  deleteLabel: (name) => `${name} dosyasını sil`,
  problems: {
    empty: (name) => `${name} boş.`,
    tooLarge: (name) => `${name} çok büyük, en fazla ${maxSize} olabilir.`,
    wrongType: (name) => `${name} JPG, PNG, WebP ya da PDF değil.`,
    tooMany: (name) => `${name} eklenmedi: bir işleme en fazla 5 fiş eklenir.`,
    failed: (name, reason) => `${name} eklenmedi. ${reason}`,
  },
  errors: {
    RECEIPT_TOO_LARGE: `Dosya çok büyük, en fazla ${maxSize} olabilir.`,
    RECEIPT_EMPTY: 'Dosya boş.',
    RECEIPT_TYPE_NOT_SUPPORTED: 'Yalnızca JPG, PNG, WebP ve PDF eklenebilir.',
    TOO_MANY_RECEIPTS: 'Bir işleme en fazla 5 fiş eklenir.',
    TRANSACTION_NOT_FOUND: 'Bu işlem artık yok.',
    RECEIPT_NOT_FOUND: 'Bu fiş artık yok.',
    RECEIPT_FILE_MISSING: 'Bu fişin dosyasına artık ulaşılamıyor.',
  },
  viewer: {
    loading: 'Dosya yükleniyor',
    loadFailed: 'Dosya yüklenemedi.',
    openPdf: 'PDF’yi aç',
    download: 'İndir',
  },
  remove: {
    title: 'Bu fiş silinsin mi?',
    description: (name) => `${name} silinecek. Bu işlem geri alınamaz.`,
  },
}

export const receiptsMessages = { en, tr }
