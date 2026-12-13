import { Outlet } from 'react-router'

import { ThemeToggle } from '@/components/theme/theme-toggle'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { RateBar } from '@/features/exchange-rates/components/rate-bar'
import { NotificationBell } from '@/features/notifications/components/notification-bell'
import { useMessages } from '@/i18n/language-context'

import { AppSidebar } from './app-sidebar'
import { NavigationTrigger } from './navigation-trigger'
import { UserMenu } from './user-menu'

export function AppLayout() {
  const { shell } = useMessages()
  return (
    <SidebarProvider>
      <AppSidebar />
      {/* min-w-0: the rate bar's long line must not widen the page. */}
      <SidebarInset className="min-w-0">
        <RateBar />
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background px-4">
          <NavigationTrigger />
          <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
          {/* On phones the sidebar (and its app name) is hidden in a sheet. */}
          <span className="font-brand text-lg font-bold md:hidden">{shell.appName}</span>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <div className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
