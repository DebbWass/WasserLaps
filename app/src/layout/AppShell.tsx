import { NavLink, Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'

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
  return (
    <div className="shell">
      <header className="app-bar">
        <img src="/favicon.svg" alt="" />
        <Wordmark />
      </header>
      <main>
        <Outlet />
      </main>
      <nav className="nav" aria-label={t('nav.label')}>
        <NavLink to="/" end>
          {t('nav.workouts')}
        </NavLink>
        <NavLink to="/import">{t('nav.import')}</NavLink>
        <NavLink to="/settings">{t('nav.settings')}</NavLink>
      </nav>
    </div>
  )
}
