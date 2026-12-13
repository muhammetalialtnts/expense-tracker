import { Wallet } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { isNavItemActive, navGroups } from '@/config/navigation'
import { useIsAiOn } from '@/features/ai/api'
import { ApiStatus } from '@/features/health/components/api-status'
import { useMessages } from '@/i18n/language-context'

export function AppSidebar() {
  const { pathname } = useLocation()
  const { isMobile, setOpenMobile } = useSidebar()
  const { shell } = useMessages()
  const isAiOn = useIsAiOn()

  // On phones the sidebar is a sheet over the page; picking a page should reveal that page.
  function closeMobileSheet() {
    if (isMobile) setOpenMobile(false)
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <header className="flex items-center gap-2 px-2 py-1.5 font-semibold">
          <Wallet className="size-5 shrink-0" aria-hidden />
          <span className="truncate font-brand text-lg font-bold group-data-[collapsible=icon]:hidden">
            {shell.appName}
          </span>
        </header>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label={shell.nav.label} className="flex flex-col gap-2 py-2">
          {navGroups.map((group) => {
            const label = group.label && shell.navGroups[group.label]
            const items = group.items.filter((item) => isAiOn || !item.requiresAi)
            return (
              <SidebarGroup key={group.id}>
                {label ? <SidebarGroupLabel>{label}</SidebarGroupLabel> : null}
                <SidebarGroupContent>
                  <SidebarMenu aria-label={label} className="gap-1.5">
                    {items.map((item) => (
                      <SidebarMenuItem key={item.path}>
                        <SidebarMenuButton
                          asChild
                          isActive={isNavItemActive(pathname, item.path)}
                          tooltip={shell.nav[item.page]}
                          className="h-9 data-active:bg-sidebar-active data-active:hover:bg-sidebar-active"
                        >
                          <NavLink
                            to={item.path}
                            end={item.path === '/'}
                            onClick={closeMobileSheet}
                          >
                            <item.icon aria-hidden />
                            <span>{shell.nav[item.page]}</span>
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )
          })}
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <ApiStatus />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
