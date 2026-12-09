const DEFAULT_API_URL = 'http://localhost:8000'

function readApiUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim()
  const url = configured && configured.length > 0 ? configured : DEFAULT_API_URL
  return url.replace(/\/+$/, '')
}

export const env = {
  apiUrl: readApiUrl(),
} as const
