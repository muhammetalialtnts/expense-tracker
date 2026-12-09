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

export interface NavItem {
  title: string
  path: string
  icon: LucideIcon
  description: string
  /** Task in TASKS.md that builds the real page; shown on the placeholder until then. */
  plannedIn: string
}

export const navItems: readonly NavItem[] = [
  {
    title: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    description: 'Your spending, income and budgets at a glance.',
    plannedIn: 'T-052',
  },
  {
    title: 'Transactions',
    path: '/transactions',
    icon: ArrowLeftRight,
    description: 'Every expense, income and transfer.',
    plannedIn: 'T-025',
  },
  {
    title: 'Recurring',
    path: '/recurring',
    icon: Repeat,
    description: 'Subscriptions, rent and other repeating payments.',
    plannedIn: 'T-034',
  },
  {
    title: 'Budgets',
    path: '/budgets',
    icon: PiggyBank,
    description: 'Monthly limits per category.',
    plannedIn: 'T-041',
  },
  {
    title: 'Accounts',
    path: '/accounts',
    icon: Wallet,
    description: 'Cash, bank accounts and credit cards.',
    plannedIn: 'T-023',
  },
  {
    title: 'Categories',
    path: '/categories',
    icon: Tags,
    description: 'How your money is grouped.',
    plannedIn: 'T-024',
  },
  {
    title: 'Reports',
    path: '/reports',
    icon: ChartColumn,
    description: 'Breakdowns over any date range, with CSV export.',
    plannedIn: 'T-053',
  },
  {
    title: 'Settings',
    path: '/settings',
    icon: Settings,
    description: 'Profile, currency, timezone and password.',
    plannedIn: 'T-014',
  },
]

export function isNavItemActive(pathname: string, itemPath: string): boolean {
  if (itemPath === '/') return pathname === '/'
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`)
}
