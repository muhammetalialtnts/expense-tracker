import { Wallet } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { isNavItemActive, navItems } from '@/config/navigation'
import { ApiStatus } from '@/features/health/components/api-status'

export function AppSidebar() {
  const { pathname } = useLocation()
  const { isMobile, setOpenMobile } = useSidebar()

  // On phones the sidebar is a sheet over the page; picking a page should reveal that page.
  function closeMobileSheet() {
    if (isMobile) setOpenMobile(false)
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1.5 font-semibold">
          <Wallet className="size-5 shrink-0" aria-hidden />
          <span className="truncate group-data-[collapsible=icon]:hidden">Expense Tracker</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Main">
              <SidebarMenu>
                {navItems.map((item) => (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton
                      asChild
                      isActive={isNavItemActive(pathname, item.path)}
                      tooltip={item.title}
                    >
                      <NavLink to={item.path} end={item.path === '/'} onClick={closeMobileSheet}>
                        <item.icon aria-hidden />
                        <span>{item.title}</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <ApiStatus />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
