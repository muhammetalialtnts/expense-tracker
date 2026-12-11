import type { ReactNode } from 'react'
import type { RouteObject } from 'react-router'

import { AppLayout } from '@/components/layout/app-layout'
import { navItems } from '@/config/navigation'
import { AccountsPage } from '@/features/accounts/pages/accounts-page'
import { BudgetsPage } from '@/features/budgets/pages/budgets-page'
import { CategoriesPage } from '@/features/categories/pages/categories-page'
import { DashboardPage } from '@/features/dashboard/pages/dashboard-page'
import { RecurringPage } from '@/features/recurring/pages/recurring-page'
import { ReportsPage } from '@/features/reports/pages/reports-page'
import { TransactionsPage } from '@/features/transactions/pages/transactions-page'
import { GuestOnly, RequireAuth } from '@/features/auth/components/route-guards'
import { LoginPage } from '@/features/auth/pages/login-page'
import { RegisterPage } from '@/features/auth/pages/register-page'
import { LOGIN_PATH, REGISTER_PATH } from '@/features/auth/return-path'
import { SettingsPage } from '@/features/settings/pages/settings-page'
import { NotFoundPage } from '@/pages/not-found-page'
import { PlaceholderPage } from '@/pages/placeholder-page'

// Each feature task swaps its placeholder for the real page here, keyed by the nav item's path.
const builtPages: Partial<Record<string, ReactNode>> = {
  '/': <DashboardPage />,
  '/accounts': <AccountsPage />,
  '/budgets': <BudgetsPage />,
  '/categories': <CategoriesPage />,
  '/recurring': <RecurringPage />,
  '/reports': <ReportsPage />,
  '/transactions': <TransactionsPage />,
  '/settings': <SettingsPage />,
}

const pageRoutes: RouteObject[] = navItems.map((item) => {
  const element = builtPages[item.path] ?? (
    <PlaceholderPage title={item.title} description={item.description} plannedIn={item.plannedIn} />
  )
  return item.path === '/' ? { index: true, element } : { path: item.path, element }
})

export const routes: RouteObject[] = [
  {
    // Signed-out pages, outside the app layout.
    element: <GuestOnly />,
    children: [
      { path: LOGIN_PATH, element: <LoginPage /> },
      { path: REGISTER_PATH, element: <RegisterPage /> },
    ],
  },
  {
    // Everything else requires a session.
    element: <RequireAuth />,
    children: [
      {
        path: '/',
        element: <AppLayout />,
        children: [...pageRoutes, { path: '*', element: <NotFoundPage /> }],
      },
    ],
  },
]
