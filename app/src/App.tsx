import { createBrowserRouter, Link, RouterProvider } from 'react-router'
import { useTranslation } from 'react-i18next'
import { AppShell } from './layout/AppShell'
import { Placeholder } from './screens/Placeholder'
import { Settings } from './screens/Settings'

function NotFound() {
  const { t } = useTranslation()
  return (
    <section className="card">
      <h1>{t('screen.notFound')}</h1>
      <Link to="/">{t('backHome')}</Link>
    </section>
  )
}

// Screens SC-01..SC-07 (docs/DESIGN.md §6). Placeholders until their increment.
const router = createBrowserRouter([
  { path: '/sign-in', element: <Placeholder title="screen.signIn" increment="INC-2" /> },
  { path: '/forgot-password', element: <Placeholder title="screen.forgotPassword" increment="INC-2" /> },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Placeholder title="screen.workouts" increment="INC-4" /> },
      { path: 'import', element: <Placeholder title="screen.import" increment="INC-3" /> },
      { path: 'workouts/:key', element: <Placeholder title="screen.workout" increment="INC-4" /> },
      { path: 'workouts/:key/sets/:n', element: <Placeholder title="screen.set" increment="INC-5" /> },
      { path: 'settings', element: <Settings /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
