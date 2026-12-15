import { signOut } from 'firebase/auth'
import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from 'firebase/firestore'
import { useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { usePrefs } from '../prefs/PrefsContext'
import type { Prefs } from '../prefs/prefs'
import { ProfilePicture } from '../profile/Avatar'
import { useProfile } from '../profile/ProfileContext'
import { ChevronEnd } from '../ui/icons'
import { install, installState, subscribeInstall } from '../app/install'
import { download, exportCsv } from '../workouts/exportCsv'
import { shortId } from '../workouts/stats'
import { useWorkouts } from '../workouts/WorkoutsContext'
import { ResetData } from './ResetData'

// SC-07 Settings (wireframe approved 2026-12-13, ADR-017): language and theme, units,
// account. Every change applies at once and is saved to the account. Watches (INC-3); data
// (CSV export) and install (INC-6, ADR-022); reset data (INC-8, ADR-024); profile entry and
// reminder switches (INC-9, ADR-025).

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

/**
 * Signs out after changes still on their way to the account are saved (at most 10 s:
 * offline they would wait for ever), then deletes the device's copy of the workouts and
 * starts the app afresh (ADR-022).
 */
async function signOutSafely() {
  const { auth, db } = firebase()
  await Promise.race([waitForPendingWrites(db).catch(() => {}), new Promise((r) => setTimeout(r, 10_000))])
  await signOut(auth)
  await terminate(db)
  // Fails only while the app is open in another tab of this browser; that tab keeps the copy.
  await clearIndexedDbPersistence(db).catch(() => {})
  window.location.assign('/sign-in')
}

/** Settings › Data: all workouts, sets and lengths, and the weight tracking (ADR-027), as one ZIP of CSV files (REQ-015). */
function Data() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { workouts, online } = useWorkouts()
  const { prefs, watchNames } = usePrefs()
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const list = workouts ?? []
  const sets = list.reduce((a, w) => a + w.sets, 0)
  const lengths = list.reduce((a, w) => a + w.lengths, 0)
  const watchName = (id: string) => watchNames[id] || shortId(id)

  async function run() {
    if (!user) return
    setState('busy')
    try {
      const blob = await exportCsv(firebase().db, user.uid, list, prefs.units, (key, options) => t(key, options ?? {}), watchName)
      download(blob, `wasserlaps-${new Date().toISOString().slice(0, 10)}.zip`)
      setState('idle')
    } catch {
      setState('failed')
    }
  }

  return (
    <section className="card">
      <h2 className="card-title">{t('settings.data')}</h2>
      {/* Nothing yet while the list loads: "no workouts" would be wrong for a moment. */}
      <p className="muted">
        {workouts === null
          ? '\u00a0'
          : list.length
          ? t('settings.exportCounts', {
              workouts: t('workouts.monthCount', { count: list.length }),
              sets: t('workout.sets', { count: sets }),
              lengths: t('workouts.lengths', { count: lengths }),
            })
          : t('settings.exportNone')}
      </p>
      <button id="export-csv" type="button" className="button" disabled={!online || !list.length || state === 'busy'} aria-busy={state === 'busy'} onClick={() => void run()}>
        {state === 'busy' ? t('settings.exporting') : t('settings.export')}
      </button>
      <p className="muted hint">{t('settings.exportHint', { units: t(prefs.units === 'm' ? 'settings.metres' : 'settings.yards') })}</p>
      {!online && <p className="muted hint">{t('settings.exportOffline')}</p>}
      {state === 'failed' && (
        <p className="bad" role="alert">
          {t('settings.exportFailed')}
        </p>
      )}
    </section>
  )
}

/** Settings › Install (REQ-014): shown as a button only when the browser offers it. */
function Install() {
  const { t } = useTranslation()
  const state = useSyncExternalStore(subscribeInstall, installState)
  return (
    <section className="card">
      <h2 className="card-title">{t('settings.install')}</h2>
      <p className="muted">{t('settings.installWhat')}</p>
      {state === 'available' && (
        <button type="button" className="button" onClick={() => void install()}>
          {t('settings.installButton')}
        </button>
      )}
      {state === 'installed' && <p>{t('settings.installed')}</p>}
      {state === 'unavailable' && <p className="muted hint">{t('settings.installUnavailable')}</p>}
    </section>
  )
}

/** The way into the profile (ADR-025): picture, name, and what is there. */
function ProfileEntry() {
  const { t } = useTranslation()
  const { profile } = useProfile()
  const name = profile?.name ?? ''
  return (
    <Link to="/settings/profile" className="card profile-entry">
      <ProfilePicture photo={profile?.photo ?? ''} name={name} size={48} />
      <span className="profile-entry-text">
        <strong>{name || t('screen.profile')}</strong>
        <span className="muted">{name ? t('profile.entry') : t('profile.entryEmpty')}</span>
      </span>
      <ChevronEnd size={20} />
    </Link>
  )
}

/** Settings › Reminders: each kind can be turned off (ADR-025). */
function ReminderSwitches() {
  const { t } = useTranslation()
  const { switches, setSwitch } = useProfile()
  return (
    <section className="card">
      <h2 className="card-title">{t('reminders.title')}</h2>
      <label className="switch-row">
        <input type="checkbox" role="switch" checked={switches.birthday} onChange={(e) => setSwitch('birthday', e.target.checked)} />
        <span>{t('reminders.switchBirthday')}</span>
      </label>
      <label className="switch-row">
        <input type="checkbox" role="switch" checked={switches.weight} onChange={(e) => setSwitch('weight', e.target.checked)} />
        <span>{t('reminders.switchWeight')}</span>
      </label>
      <label className="switch-row">
        <input type="checkbox" role="switch" checked={switches.age} onChange={(e) => setSwitch('age', e.target.checked)} />
        <span>{t('reminders.switchAge')}</span>
      </label>
      <label className="switch-row">
        <input type="checkbox" role="switch" checked={switches.watches} onChange={(e) => setSwitch('watches', e.target.checked)} />
        <span>{t('reminders.switchWatches')}</span>
      </label>
      <p className="muted hint">{t('reminders.hint')}</p>
    </section>
  )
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
      <ProfileEntry />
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
        <ReminderSwitches />
        <Watches />
        <Data />
        <Install />
        <ResetData />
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
          <p className="muted hint">{t('settings.signOutClears')}</p>
        </section>
      </div>
    </>
  )
}
