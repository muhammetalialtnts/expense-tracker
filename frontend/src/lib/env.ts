const DEFAULT_API_URL = 'http://localhost:8000'

function readApiUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim()
  const url = configured && configured.length > 0 ? configured : DEFAULT_API_URL
  return url.replace(/\/+$/, '')
}

const DEFAULT_RECEIPT_MAX_MB = 10

/** The same limit as the server's RECEIPT_MAX_MB. */
function readReceiptMaxMb(): number {
  const configured = Number(import.meta.env.VITE_RECEIPT_MAX_MB)
  return configured > 0 ? configured : DEFAULT_RECEIPT_MAX_MB
}

export const env = {
  apiUrl: readApiUrl(),
  receiptMaxMb: readReceiptMaxMb(),
} as const
