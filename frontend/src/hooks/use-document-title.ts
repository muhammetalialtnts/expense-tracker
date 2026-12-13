import { useEffect } from 'react'

import { useMessages } from '@/i18n/language-context'

/** Names the browser tab after the page: "Budgets · Hesapça". Without a page, just the app. */
export function useDocumentTitle(page: string | undefined): void {
  const { appName } = useMessages().shell
  useEffect(() => {
    document.title = page ? `${page} · ${appName}` : appName
  }, [page, appName])
}
