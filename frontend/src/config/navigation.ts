import {
  ArrowLeftRight,
  ChartColumn,
  LayoutDashboard,
  type LucideIcon,
  PiggyBank,
  Repeat,
  Settings,
  Tags,
  Wallet,
} from 'lucide-react'

import type { Messages } from '@/i18n/messages'

export type NavPage = Exclude<keyof Messages['shell']['nav'], 'label'>

export interface NavItem {
  /** Key of the page's title in `messages.shell.nav`. */
  page: NavPage
  path: string
  icon: LucideIcon
}

export const navItems: readonly NavItem[] = [
  { page: 'dashboard', path: '/', icon: LayoutDashboard },
  { page: 'transactions', path: '/transactions', icon: ArrowLeftRight },
  { page: 'recurring', path: '/recurring', icon: Repeat },
  { page: 'budgets', path: '/budgets', icon: PiggyBank },
  { page: 'accounts', path: '/accounts', icon: Wallet },
  { page: 'categories', path: '/categories', icon: Tags },
  { page: 'reports', path: '/reports', icon: ChartColumn },
  { page: 'settings', path: '/settings', icon: Settings },
]

export function isNavItemActive(pathname: string, itemPath: string): boolean {
  if (itemPath === '/') return pathname === '/'
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`)
}
