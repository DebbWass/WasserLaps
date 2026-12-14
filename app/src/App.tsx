import { lazy, Suspense } from 'react'
import { createBrowserRouter, Link, RouterProvider } from 'react-router'
import { useTranslation } from 'react-i18next'
import { RequireAuth } from './auth/AuthContext'
import { AppShell } from './layout/AppShell'
import { AuthLayout } from './layout/AuthLayout'
import { ForgotPassword } from './screens/ForgotPassword'
import { Import } from './screens/Import'
import { Placeholder } from './screens/Placeholder'
import { Settings } from './screens/Settings'
import { Workout } from './screens/Workout'
import { Workouts } from './screens/Workouts'
import { SignIn } from './screens/SignIn'

// The charts library is loaded only when Progress opens.
const Progress = lazy(() => import('./screens/Progress').then((m) => ({ default: m.Progress })))

function NotFound() {
  const { t } = useTranslation()
  return (
    <section className="card">
      <h1>{t('screen.notFound')}</h1>
      <Link to="/">{t('backHome')}</Link>
    </section>
  )
}

// Screens SC-01..SC-08 (docs/DESIGN.md §6). Placeholders until their increment.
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
          { path: 'workouts/:key/sets/:n', element: <Placeholder title="screen.set" increment="INC-5" /> },
          { path: 'settings', element: <Settings /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
