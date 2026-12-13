import { Outlet, useLocation } from 'react-router'

import { ThemeToggle } from '@/components/theme/theme-toggle'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { isNavItemActive, navItems } from '@/config/navigation'
import { RateBar } from '@/features/exchange-rates/components/rate-bar'
import { useLiveUpdates } from '@/features/live-updates/use-live-updates'
import { NotificationBell } from '@/features/notifications/components/notification-bell'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useMessages } from '@/i18n/language-context'

import { AppSidebar } from './app-sidebar'
import { NavigationTrigger } from './navigation-trigger'
import { UserMenu } from './user-menu'

const CONTENT_ID = 'page-content'

export function AppLayout() {
  const { shell } = useMessages()
  const { pathname } = useLocation()
  const page = navItems.find((item) => isNavItemActive(pathname, item.path))?.page
  useLiveUpdates()
  useDocumentTitle(page && shell.nav[page])
  return (
    <SidebarProvider>
      {/* First in the tab order, so keyboard users need not go through the whole menu. */}
      <a
        href={`#${CONTENT_ID}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:border focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium"
        onClick={(event) => {
          // Moves the focus without adding "#page-content" to the address.
          event.preventDefault()
          document.getElementById(CONTENT_ID)?.focus()
        }}
      >
        {shell.skipToContent}
      </a>
      <AppSidebar />
      {/* min-w-0: the rate bar's long line must not widen the page. */}
      <SidebarInset className="min-w-0">
        <RateBar />
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background px-4">
          <NavigationTrigger />
          <Separator
            orientation="vertical"
            className="mr-2 data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center"
          />
          {/* On phones the sidebar (and its app name) is hidden in a sheet. */}
          <span className="font-brand text-lg font-bold md:hidden">{shell.appName}</span>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <div id={CONTENT_ID} tabIndex={-1} className="min-w-0 flex-1 p-4 outline-none md:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
