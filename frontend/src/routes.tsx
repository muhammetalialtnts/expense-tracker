import type { RouteObject } from 'react-router'

import { AppLayout } from '@/components/layout/app-layout'
import { navItems } from '@/config/navigation'
import { GuestOnly, RequireAuth } from '@/features/auth/components/route-guards'
import { LoginPage } from '@/features/auth/pages/login-page'
import { RegisterPage } from '@/features/auth/pages/register-page'
import { LOGIN_PATH, REGISTER_PATH } from '@/features/auth/return-path'
import { NotFoundPage } from '@/pages/not-found-page'
import { PlaceholderPage } from '@/pages/placeholder-page'

// Each feature task swaps its placeholder for the real page here.
const pageRoutes: RouteObject[] = navItems.map((item) => {
  const element = (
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
