import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { runBleImport, type BleProgress, type BleReport } from '../import/bleImport'
import { BleCancelled, BleLost, connectWatch, hasBluetooth, type WatchLink } from '../import/bluetooth'
import { usePrefs } from '../prefs/PrefsContext'
import { CheckCircle2, Info, XCircle } from '../ui/icons'
import { useFormat } from '../workouts/useFormat'

// SC-04 on the phone: import over Bluetooth (wireframe approved 2026-12-16, ADR-029): start,
// reading with Stop, report. Each new workout is saved as a summary; USB adds the rest.

type State =
  | { kind: 'idle' }
  | { kind: 'busy'; progress: BleProgress }
  | { kind: 'done'; report: BleReport }
  | { kind: 'lost' }
  | { kind: 'error' }

export function BluetoothImport() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { watchNames, setWatchName } = usePrefs()
  const f = useFormat()
  const [state, setState] = useState<State>({ kind: 'idle' })
  const stop = useRef<AbortController | null>(null)
  const link = useRef<WatchLink | null>(null)

  // A watch seen for the first time joins Settings › Watches, still without a name.
  const reported = state.kind === 'done' ? state.report.deviceId : null
  useEffect(() => {
    if (reported && !(reported in watchNames)) setWatchName(reported, '')
  }, [reported, watchNames, setWatchName])

  // Leaving the screen ends the reading and the link.
  useEffect(
    () => () => {
      stop.current?.abort()
      link.current?.close()
    },
    [],
  )

  async function run() {
    if (!user) return
    setState({ kind: 'busy', progress: { phase: 'connecting' } })
    try {
      link.current = await connectWatch()
    } catch (e) {
      setState(e instanceof BleCancelled ? { kind: 'idle' } : { kind: 'lost' })
      return
    }
    stop.current = new AbortController()
    try {
      const report = await runBleImport(firebase().db, user.uid, link.current, (progress) => setState({ kind: 'busy', progress }), stop.current.signal)
      setState({ kind: 'done', report })
    } catch (e) {
      setState(e instanceof BleLost ? { kind: 'lost' } : { kind: 'error' })
    } finally {
      link.current?.close()
      link.current = null
    }
  }

  const heading = <h1>{t('screen.import')}</h1>

  if (!hasBluetooth()) {
    return (
      <>
        {heading}
        <section className="card" role="note">
          <h2 className="card-title">{t('import.bt.title')}</h2>
          <p className="warn bt-unsupported">{t('import.bt.unsupported')}</p>
        </section>
        <p className="muted hint">{t('import.bt.usbHint')}</p>
        <p className="muted hint">{t('import.phoneHint')}</p>
      </>
    )
  }

  if (state.kind === 'busy') {
    const p = state.progress
    return (
      <>
        <h1>{p.phase === 'connecting' ? t('import.bt.connecting') : t('import.bt.reading')}</h1>
        <section className="card" aria-live="polite">
          {p.phase === 'dates' && (
            <>
              <p className="muted">{t('import.bt.onWatch', { count: p.count })}</p>
              <p>{t('import.bt.checking')}</p>
            </>
          )}
          {p.phase === 'reading' && (
            <>
              <p className="muted">{t('import.bt.onWatch', { count: p.count })}</p>
              <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done}>
                <div style={{ inlineSize: `${p.total ? (100 * p.done) / p.total : 100}%` }} />
              </div>
              {p.total > 0 && <p>{t('import.bt.ofTotal', { n: Math.min(p.done + 1, p.total), total: p.total })}</p>}
              {p.alreadyImported > 0 && <p className="muted">{t('import.bt.skipped', { count: p.alreadyImported })}</p>}
            </>
          )}
        </section>
        {p.phase !== 'connecting' && (
          <>
            <button type="button" className="button secondary" onClick={() => stop.current?.abort()}>
              {t('import.bt.stop')}
            </button>
            <p className="muted hint">{t('import.bt.keptOnStop')}</p>
          </>
        )}
      </>
    )
  }

  if (state.kind === 'done') {
    const r = state.report
    const notes = (
      <>
        {r.stopped && <p className="muted bt-stopped">{t(r.stopped === 'byOwner' ? 'import.bt.stoppedByOwner' : 'import.bt.lostMidway')}</p>}
        {r.failed.map((x, i) => (
          <section className="card note bad-note" key={i}>
            <XCircle size={20} className="bad" />
            <p className="bad">{t('import.bt.failed', { date: x.start ? f.date(x.start) : '–' })}</p>
          </section>
        ))}
        {r.deletedBefore > 0 && (
          <p className="muted">
            <Info size={18} /> {t('import.bt.deletedBefore', { count: r.deletedBefore })}
          </p>
        )}
        {r.added.length > 0 && (
          <p className="muted import-added">
            <CheckCircle2 size={18} className="ok" /> {t('import.bt.savedAsSummary', { count: r.added.length })}
          </p>
        )}
        {r.watch && (
          <p className="muted watch-read">
            {t('import.watchRead', { weight: f.weight(r.watch.weight, r.watch.weightUnit), age: r.watch.age })}
            {r.weightSaved && <> {t('import.weightSaved')}</>}
          </p>
        )}
        {r.watchProblem === 'unreadable' && <p className="warn watch-unreadable">{t('import.bt.watchUnreadable')}</p>}
      </>
    )
    if (!r.added.length && !r.failed.length) {
      return (
        <>
          {heading}
          <section className="card">
            <h2 className="card-title">{t('import.nothingNew')}</h2>
            {r.found > 0 && r.alreadyImported === r.found && <p className="muted">{t('import.allImported', { count: r.found })}</p>}
          </section>
          {notes}
          <div className="actions">
            <Link to="/" className="button">
              {t('import.toWorkouts')}
            </Link>
            <button type="button" className="button secondary" onClick={() => void run()}>
              {t('import.bt.again')}
            </button>
          </div>
        </>
      )
    }
    return (
      <>
        <h1>{t('import.doneTitle')}</h1>
        <div className="stat-row">
          <section className="card stat">
            <strong className="ok">{r.added.length}</strong>
            <span className="muted">{t('import.statNew')}</span>
          </section>
          <section className="card stat">
            <strong>{r.alreadyImported}</strong>
            <span className="muted">{t('import.statBefore')}</span>
          </section>
          <section className="card stat">
            <strong className={r.failed.length ? 'bad' : undefined}>{r.failed.length}</strong>
            <span className="muted">{t('import.statFailed')}</span>
          </section>
        </div>
        {notes}
        <div className="actions">
          <Link to="/" className="button">
            {t('import.toWorkouts')}
          </Link>
          <button type="button" className="button secondary" onClick={() => void run()}>
            {t('import.bt.again')}
          </button>
        </div>
      </>
    )
  }

  return (
    <>
      {heading}
      {state.kind === 'lost' && (
        <section className="card bad-border" role="alert">
          <p className="bad card-title">{t('import.bt.lost')}</p>
          <p className="muted">{t('import.bt.lostHint')}</p>
        </section>
      )}
      {state.kind === 'error' && (
        <section className="card bad-border" role="alert">
          <p className="bad card-title">{t('import.error')}</p>
          <p className="muted">{t('import.errorHint')}</p>
        </section>
      )}
      <section className="card">
        <h2 className="card-title">{t('import.bt.title')}</h2>
        <p className="muted">{t('import.bt.how')}</p>
      </section>
      <button type="button" className="button bt-connect" onClick={() => void run()}>
        {t('import.bt.connect')}
      </button>
      <p className="muted hint">{t('import.bt.summaryNote')}</p>
    </>
  )
}
