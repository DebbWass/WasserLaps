import { lazy, Suspense } from 'react'
import { createBrowserRouter, Link, Navigate, RouterProvider, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { RequireAuth } from './auth/AuthContext'
import { AppShell } from './layout/AppShell'
import { AuthLayout } from './layout/AuthLayout'
import { ForgotPassword } from './screens/ForgotPassword'
import { Import } from './screens/Import'
import { Profile } from './screens/Profile'
import { Settings } from './screens/Settings'
import { Workout } from './screens/Workout'
import { Workouts } from './screens/Workouts'
import { SignIn } from './screens/SignIn'

// The charts library is loaded only when Progress opens.
const Progress = lazy(() => import('./screens/Progress').then((m) => ({ default: m.Progress })))

/** A set opens in place in its workout's set list (ADR-021), so an old set address leads there. */
function SetAddress() {
  const { key = '', n = '' } = useParams()
  return <Navigate to={`/workouts/${key}?set=${encodeURIComponent(n)}`} replace />
}

function NotFound() {
  const { t } = useTranslation()
  return (
    <section className="card">
      <h1>{t('screen.notFound')}</h1>
      <Link to="/">{t('backHome')}</Link>
    </section>
  )
}

// Screens SC-01..SC-09 (docs/DESIGN.md §6); SC-06 is part of SC-05 (ADR-021). SC-09 Profile
// sits under Settings, so the navigation keeps its four items (ADR-025).
const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: '/sign-in', element: <SignIn /> },
      { path: '/forgot-password', element: <ForgotPassword /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <Workouts /> },
          { path: 'progress', element: <Suspense fallback={null}><Progress /></Suspense> },
          { path: 'import', element: <Import /> },
          { path: 'workouts/:key', element: <Workout /> },
          { path: 'workouts/:key/sets/:n', element: <SetAddress /> },
          { path: 'settings', element: <Settings /> },
          { path: 'settings/profile', element: <Profile /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
