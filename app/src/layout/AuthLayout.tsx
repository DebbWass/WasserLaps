import { Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'
import { usePrefs } from '../prefs/PrefsContext'

const Moon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
  </svg>
)
const Sun = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
)

/**
 * Frame of the signed-out screens (SC-01, SC-02, wireframes approved 2026-12-13): language
 * and theme can be switched before signing in.
 */
export function AuthLayout() {
  const { t } = useTranslation()
  const { prefs, language, setPrefs } = usePrefs()
  const dark = prefs.theme === 'dark'
  return (
    <div className="auth">
      <div className="auth-top">
        <div className="lang-switch" role="group" aria-label={t('settings.language')}>
          <button type="button" lang="he" aria-pressed={language === 'he'} onClick={() => setPrefs({ language: 'he' })}>
            עברית
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" lang="en" aria-pressed={language === 'en'} onClick={() => setPrefs({ language: 'en' })}>
            English
          </button>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={dark ? t('auth.lightTheme') : t('auth.darkTheme')}
          onClick={() => setPrefs({ theme: dark ? 'light' : 'dark' })}
        >
          {dark ? <Sun /> : <Moon />}
        </button>
      </div>
      <main className="auth-main">
        <Outlet />
      </main>
    </div>
  )
}
