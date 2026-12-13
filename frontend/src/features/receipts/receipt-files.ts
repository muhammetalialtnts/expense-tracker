import { currentLocale } from '@/i18n/current'
import { env } from '@/lib/env'

/** What the server accepts, checked in the browser first so mistakes are caught before uploading.
 * The server checks the file's content again and has the final say. */

export const MAX_RECEIPT_BYTES = env.receiptMaxMb * 1024 * 1024
export const MAX_RECEIPTS_PER_TRANSACTION = 5

export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const

/** For the file picker's `accept`; on a phone this also offers the camera. */
export const RECEIPT_ACCEPT = RECEIPT_TYPES.join(',')

const BYTES_PER_KB = 1024
const BYTES_PER_MB = BYTES_PER_KB * 1024

export type ReceiptFileProblem = 'empty' | 'too-large' | 'wrong-type'

/** What is wrong with a chosen file, or `null` if it can be uploaded. */
export function checkReceiptFile(file: Pick<File, 'size' | 'type'>): ReceiptFileProblem | null {
  if (file.size === 0) return 'empty'
  if (file.size > MAX_RECEIPT_BYTES) return 'too-large'
  // An unknown type (some phones leave it empty) is left to the server, which reads the content.
  if (file.type !== '' && !RECEIPT_TYPES.some((type) => type === file.type)) return 'wrong-type'
  return null
}

export function isImageType(contentType: string): boolean {
  return contentType.startsWith('image/')
}

/** "340 KB", "2.3 MB". */
export function formatFileSize(bytes: number): string {
  const format = (value: number) =>
    new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 }).format(value)
  if (bytes >= BYTES_PER_MB) return `${format(bytes / BYTES_PER_MB)} MB`
  return `${format(Math.max(1, Math.round(bytes / BYTES_PER_KB)))} KB`
}
