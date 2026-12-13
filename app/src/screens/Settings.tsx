import { signOut } from 'firebase/auth'
import { waitForPendingWrites } from 'firebase/firestore'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { usePrefs } from '../prefs/PrefsContext'
import type { Prefs } from '../prefs/prefs'

// SC-07 Settings (wireframe approved 2026-12-13, ADR-017): language and theme, units,
// account. Every change applies at once and is saved to the account. Watches (INC-3) and
// data, import and CSV export (INC-3, INC-6) are added with their increments.

interface Choice<K extends keyof Prefs> {
  value: Prefs[K]
  label: string
  lang?: string
}

function Choices<K extends keyof Prefs>({ name, legend, options }: { name: K; legend: string; options: Choice<K>[] }) {
  const { prefs, setPrefs } = usePrefs()
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="choices">
        {options.map((o) => (
          <label key={o.value} lang={o.lang}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={prefs[name] === o.value}
              onChange={() => setPrefs({ [name]: o.value } as Partial<Prefs>)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Signs out after changes still on their way to the account are saved (at most 10 s: offline they would wait for ever). */
async function signOutSafely() {
  const { auth, db } = firebase()
  await Promise.race([waitForPendingWrites(db).catch(() => {}), new Promise((r) => setTimeout(r, 10_000))])
  await signOut(auth)
}

/** Watches seen in imports, each with a name the owner may give it (CR-001). */
function Watches() {
  const { t } = useTranslation()
  const { watchNames, setWatchName } = usePrefs()
  const ids = Object.keys(watchNames).sort()
  return (
    <section className="card">
      <h2 className="card-title">{t('settings.watches')}</h2>
      {ids.length === 0 && <p className="muted hint">{t('settings.watchesEmpty')}</p>}
      {ids.map((id) => {
        const short = id.slice(-4)
        return (
          <label className="watch-row" key={id}>
            <span className="muted">{t('settings.watchName', { id: short })}</span>
            <input
              type="text"
              maxLength={40}
              defaultValue={watchNames[id]}
              placeholder={t('settings.watchUnnamed', { id: short })}
              onBlur={(e) => {
                const name = e.target.value.trim()
                if (name !== watchNames[id]) setWatchName(id, name)
              }}
            />
          </label>
        )
      })}
    </section>
  )
}

export function Settings() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [leaving, setLeaving] = useState(false)

  return (
    <>
      <h1>{t('screen.settings')}</h1>
      <div className="settings-grid">
        <section className="card">
          <Choices
            name="language"
            legend={t('settings.language')}
            options={[
              { value: 'auto', label: t('settings.languageAuto') },
              { value: 'he', label: 'עברית', lang: 'he' },
              { value: 'en', label: 'English', lang: 'en' },
            ]}
          />
          <Choices
            name="theme"
            legend={t('settings.theme')}
            options={[
              { value: 'dark', label: t('settings.themeDark') },
              { value: 'light', label: t('settings.themeLight') },
            ]}
          />
        </section>
        <section className="card">
          <Choices
            name="units"
            legend={t('settings.units')}
            options={[
              { value: 'm', label: t('settings.metres') },
              { value: 'yd', label: t('settings.yards') },
            ]}
          />
          <p className="muted hint">{t('settings.unitsHint')}</p>
        </section>
        <Watches />
        <section className="card account">
          <h2>{t('settings.account')}</h2>
          <p className="muted">
            <bdi>{user?.email}</bdi>
          </p>
          <button
            type="button"
            className="button secondary"
            disabled={leaving}
            aria-busy={leaving}
            onClick={() => {
              setLeaving(true)
              void signOutSafely()
            }}
          >
            {leaving ? t('settings.signingOut') : t('settings.signOut')}
          </button>
        </section>
      </div>
    </>
  )
}
