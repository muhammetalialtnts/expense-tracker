import type { ReactNode } from 'react'
import type { RouteObject } from 'react-router'

import { AppLayout } from '@/components/layout/app-layout'
import { type NavPage, navItems } from '@/config/navigation'
import { AccountsPage } from '@/features/accounts/pages/accounts-page'
import { AssistantPage } from '@/features/assistant/pages/assistant-page'
import { BudgetsPage } from '@/features/budgets/pages/budgets-page'
import { CategoriesPage } from '@/features/categories/pages/categories-page'
import { DashboardPage } from '@/features/dashboard/pages/dashboard-page'
import { CONFIRM_EMAIL_PATH, UNSUBSCRIBE_PATH } from '@/features/email-settings/email-link'
import { ConfirmEmailPage, UnsubscribePage } from '@/features/email-settings/pages/email-link-pages'
import { ProductsPage } from '@/features/products/pages/products-page'
import { GoalsPage } from '@/features/goals/pages/goals-page'
import { HouseholdPage } from '@/features/households/pages/household-page'
import { HouseholdsPage } from '@/features/households/pages/households-page'
import { JoinPage } from '@/features/households/pages/join-page'
import { NotificationPage } from '@/features/notifications/pages/notification-page'
import { RecurringPage } from '@/features/recurring/pages/recurring-page'
import { ReportsPage } from '@/features/reports/pages/reports-page'
import { SubscriptionsPage } from '@/features/subscriptions/pages/subscriptions-page'
import { TransactionsPage } from '@/features/transactions/pages/transactions-page'
import { GuestOnly, RequireAuth, RequireSetupDone } from '@/features/auth/components/route-guards'
import { LoginPage } from '@/features/auth/pages/login-page'
import { RegisterPage } from '@/features/auth/pages/register-page'
import { LOGIN_PATH, REGISTER_PATH } from '@/features/auth/return-path'
import { SettingsPage } from '@/features/settings/pages/settings-page'
import { SetupPage } from '@/features/setup/pages/setup-page'
import { SETUP_PATH } from '@/features/setup/setup-paths'
import { NotFoundPage } from '@/pages/not-found-page'

const pages: Record<NavPage, ReactNode> = {
  dashboard: <DashboardPage />,
  accounts: <AccountsPage />,
  assistant: <AssistantPage />,
  budgets: <BudgetsPage />,
  goals: <GoalsPage />,
  products: <ProductsPage />,
  households: <HouseholdsPage />,
  categories: <CategoriesPage />,
  recurring: <RecurringPage />,
  reports: <ReportsPage />,
  subscriptions: <SubscriptionsPage />,
  transactions: <TransactionsPage />,
  settings: <SettingsPage />,
}

const pageRoutes: RouteObject[] = navItems.map((item) => {
  const element = pages[item.page]
  return item.path === '/' ? { index: true, element } : { path: item.path, element }
})

export const routes: RouteObject[] = [
  // Opened from an email, signed in or not.
  { path: CONFIRM_EMAIL_PATH, element: <ConfirmEmailPage /> },
  { path: UNSUBSCRIBE_PATH, element: <UnsubscribePage /> },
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
      // First-time setup, outside the app layout; it sends finished users to the dashboard.
      { path: SETUP_PATH, element: <SetupPage /> },
      {
        // The app proper: new users are sent to the setup first.
        element: <RequireSetupDone />,
        children: [
          {
            path: '/',
            element: <AppLayout />,
            children: [
              ...pageRoutes,
              // `join` must stay ahead of `:householdId`: it is an invite link, not an id.
              { path: 'households/join', element: <JoinPage /> },
              { path: 'households/:householdId', element: <HouseholdPage /> },
              // Opened from the bell in the header, so it has no sidebar item.
              { path: 'notifications/:notificationId', element: <NotificationPage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
]
