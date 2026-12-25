import {
  ArrowLeftRight,
  ChartColumn,
  CreditCard,
  House,
  LayoutDashboard,
  type LucideIcon,
  MessageSquare,
  PiggyBank,
  Repeat,
  Settings,
  Tag,
  Tags,
  Target,
  Wallet,
} from 'lucide-react'

import type { Messages } from '@/i18n/messages'

export type NavPage = Exclude<keyof Messages['shell']['nav'], 'label'>

export interface NavItem {
  /** Key of the page's title in `messages.shell.nav`. */
  page: NavPage
  path: string
  icon: LucideIcon
  /** Shown in the sidebar only while AI features are on. */
  requiresAi?: boolean
}

export type NavGroupLabel = keyof Messages['shell']['navGroups']

export interface NavGroup {
  id: string
  /** Key of the heading in `messages.shell.navGroups`; groups without one show only their links. */
  label?: NavGroupLabel
  items: readonly NavItem[]
}

export const navGroups: readonly NavGroup[] = [
  {
    id: 'overview',
    items: [
      { page: 'dashboard', path: '/', icon: LayoutDashboard },
      { page: 'subscriptions', path: '/subscriptions', icon: CreditCard },
      { page: 'reports', path: '/reports', icon: ChartColumn },
      { page: 'assistant', path: '/assistant', icon: MessageSquare, requiresAi: true },
    ],
  },
  {
    id: 'spending',
    label: 'spending',
    // Transactions fill up budgets, so people move between these two: keep them together.
    items: [
      { page: 'transactions', path: '/transactions', icon: ArrowLeftRight },
      { page: 'budgets', path: '/budgets', icon: PiggyBank },
      { page: 'goals', path: '/goals', icon: Target },
      { page: 'products', path: '/products', icon: Tag },
      { page: 'households', path: '/households', icon: House },
      { page: 'recurring', path: '/recurring', icon: Repeat },
    ],
  },
  {
    id: 'setup',
    label: 'setup',
    items: [
      { page: 'accounts', path: '/accounts', icon: Wallet },
      { page: 'categories', path: '/categories', icon: Tags },
      { page: 'settings', path: '/settings', icon: Settings },
    ],
  },
]

export const navItems: readonly NavItem[] = navGroups.flatMap((group) => group.items)

export function isNavItemActive(pathname: string, itemPath: string): boolean {
  if (itemPath === '/') return pathname === '/'
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`)
}
