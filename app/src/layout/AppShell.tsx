import { useEffect } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { cleanupDebugCopies } from '../import/cleanup'
import { ProfileProvider } from '../profile/ProfileContext'
import { WorkoutsProvider } from '../workouts/WorkoutsContext'

export function Wordmark() {
  return (
    <span className="wordmark" aria-label="WasserLaps">
      <span className="a">Wasser</span>
      <span className="b">Laps</span>
    </span>
  )
}

/** App bar, main area and navigation: bottom bar on the phone, side column on the PC. */
export function AppShell() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const uid = user?.uid

  // Debug copies older than 3 months are deleted when the app opens (CR-002, AC-011).
  useEffect(() => {
    if (uid) void cleanupDebugCopies(firebase().db, uid).catch(() => {})
  }, [uid])
  return (
    <div className="shell">
      <header className="app-bar">
        <img src="/favicon.svg" alt="" />
        <Wordmark />
      </header>
      <main>
        <ProfileProvider>
          <WorkoutsProvider>
            <Outlet />
          </WorkoutsProvider>
        </ProfileProvider>
      </main>
      <nav className="nav" aria-label={t('nav.label')}>
        <NavLink to="/" end>
          {t('nav.workouts')}
        </NavLink>
        <NavLink to="/progress">{t('nav.progress')}</NavLink>
        <NavLink to="/import">{t('nav.import')}</NavLink>
        <NavLink to="/settings">{t('nav.settings')}</NavLink>
      </nav>
    </div>
  )
}
