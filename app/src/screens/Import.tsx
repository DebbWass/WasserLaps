import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { runImport, WrongFolderError, type ImportReport, type PickedFile, type Progress } from '../import/importer'
import { usePrefs } from '../prefs/PrefsContext'
import { AlertTriangle, CheckCircle2, Info, XCircle } from '../ui/icons'
import { useFormat } from '../workouts/useFormat'
import { BluetoothImport } from './BluetoothImport'

// SC-04 Import from the watch (wireframe approved 2026-12-13, ADR-018): start, in progress,
// report, wrong folder / nothing new. Picking a folder needs a PC browser (Chrome or Edge).
// On the phone the screen is the Bluetooth import (ADR-029).

type State =
  | { kind: 'idle' }
  | { kind: 'busy'; progress: Progress }
  | { kind: 'done'; report: ImportReport; files: PickedFile[] }
  | { kind: 'wrongFolder' }
  | { kind: 'error'; message: string }

const isPhone = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches

function toPicked(list: FileList): PickedFile[] {
  return Array.from(list, (f) => ({
    path: f.webkitRelativePath || f.name,
    size: f.size,
    read: () => f.arrayBuffer(),
  }))
}

/** The watch's own local time, written as on the watch (no time-zone shift). */
function useDate() {
  const { i18n } = useTranslation()
  // An ISO time without a zone is read as local time, so the date stays as on the watch.
  return (start: string) =>
    new Intl.DateTimeFormat(i18n.language === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(start))
}

export function Import() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { watchNames, setWatchName } = usePrefs()
  const [state, setState] = useState<State>({ kind: 'idle' })
  const input = useRef<HTMLInputElement>(null)
  const formatDate = useDate()
  const f = useFormat()
  const formatTime = f.time

  // The folder picker is a plain file input; React does not know the directory attribute.
  useEffect(() => {
    input.current?.setAttribute('webkitdirectory', '')
    input.current?.setAttribute('directory', '')
  }, [state.kind])

  // A watch seen for the first time joins Settings › Watches, still without a name.
  const reportedDevice = state.kind === 'done' ? state.report.deviceId : null
  useEffect(() => {
    if (reportedDevice && !(reportedDevice in watchNames)) setWatchName(reportedDevice, '')
  }, [reportedDevice, watchNames, setWatchName])

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (!files?.length) return
    const picked = toPicked(files)
    e.target.value = ''
    await run(picked)
  }

  /** Imports the picked folder; `restore` names deleted workouts to import all the same. */
  async function run(picked: PickedFile[], restore: string[] = []) {
    if (!user) return
    setState({ kind: 'busy', progress: { phase: 'reading' } })
    try {
      const report = await runImport(firebase().db, user.uid, picked, (progress) => setState({ kind: 'busy', progress }), undefined, restore)
      setState({ kind: 'done', report, files: picked })
    } catch (err) {
      if (err instanceof WrongFolderError) setState({ kind: 'wrongFolder' })
      else setState({ kind: 'error', message: (err as Error).message })
    }
  }

  const picker = (label: string, secondary = false) => (
    <>
      <input ref={input} id="watch-folder" type="file" multiple hidden onChange={(e) => void onPick(e)} />
      <label htmlFor="watch-folder" className={secondary ? 'button secondary' : 'button'} role="button" tabIndex={0} onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          input.current?.click()
        }
      }}>
        {label}
      </label>
    </>
  )

  // On the phone: import over Bluetooth (ADR-029).
  if (isPhone()) return <BluetoothImport />

  if (state.kind === 'busy') {
    const p = state.progress
    return (
      <>
        <h1>{t('screen.import')}</h1>
        <section className="card" aria-live="polite">
          {p.phase === 'reading' ? (
            <p>{t('import.reading')}</p>
          ) : (
            <>
              <div className="progress-head">
                <span>{t('import.saving')}</span>
                <span className="muted">{t('import.ofTotal', { done: p.done, total: p.total })}</span>
              </div>
              <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done}>
                <div style={{ inlineSize: `${p.total ? (100 * p.done) / p.total : 100}%` }} />
              </div>
              <p className="muted import-counts">
                {t('import.found', { count: p.found })}
                <br />
                {t('import.alreadyBefore', { count: p.alreadyImported })}
                <br />
                {t('import.new', { count: p.total })}
              </p>
            </>
          )}
        </section>
        <p className="muted hint">{t('import.keepConnected')}</p>
      </>
    )
  }

  if (state.kind === 'done') {
    const r = state.report
    const files = state.files
    const deletedBefore = r.deletedBefore.length > 0 && (
      <section className="card note">
        <Info size={20} />
        <div>
          <p>{t('import.deletedBefore', { count: r.deletedBefore.length })}</p>
          <ul className="deleted-before">
            {r.deletedBefore.map((d) => (
              <li key={d.key}>
                <span className="muted">
                  {formatDate(d.start)} · <bdi>{formatTime(d.start)}</bdi> · {f.distance(d.distanceM)}
                </span>
                <button type="button" className="button secondary" onClick={() => void run(files, [d.key])}>
                  {t('import.importAnyway')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    )
    // The watch's settings (ADR-027), read at every import, also with nothing new.
    const watchLines = (
      <>
        {r.watch && (
          <p className="muted watch-read">
            {t('import.watchRead', { weight: f.weight(r.watch.weight, r.watch.weightUnit), age: r.watch.age })}
            {r.weightSaved && <> {t('import.weightSaved')}</>}
          </p>
        )}
        {r.watchProblem === 'workoutsChosen' ? (
          <p className="muted hint log-outside">{t(r.logOutsideChoice ? 'import.bothOutsideChoice' : 'import.watchOutsideChoice')}</p>
        ) : (
          r.logOutsideChoice && <p className="muted hint log-outside">{t('import.logOutsideChoice')}</p>
        )}
        {r.watchProblem === 'unreadable' && <p className="warn watch-unreadable">{t('import.watchUnreadable')}</p>}
      </>
    )
    // Bluetooth summaries this import completed with sets and lengths (ADR-029).
    const completed = r.completed.length > 0 && (
      <p className="muted import-completed">
        <CheckCircle2 size={18} className="ok" /> {t('import.completed', { count: r.completed.length })}
      </p>
    )
    if (!r.added.length && !r.failed.length) {
      return (
        <>
          <h1>{t('screen.import')}</h1>
          <section className="card">
            <h2 className="card-title">{t('import.nothingNew')}</h2>
            <p className="muted">{t('import.allImported', { count: r.alreadyImported + r.completed.length })}</p>
          </section>
          {completed}
          {watchLines}
          {deletedBefore}
          {picker(t('import.pickAgain'))}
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
        {r.failed.map((f) => (
          <section className="card note bad-note" key={f.file}>
            <XCircle size={20} className="bad" />
            <div>
              <p className="bad">
                {t('import.failedFile')} <bdi dir="ltr">{f.file}</bdi>
              </p>
              <p className="muted">
                {t(`import.why.${f.kind}`)} {t('import.othersFine')}
              </p>
            </div>
          </section>
        ))}
        {r.warnings.map((w) => (
          <section className="card note" key={w.key + w.kind}>
            <AlertTriangle size={20} className="warn" />
            <div>
              <p className="warn">{t('import.warnTitle', { date: formatDate(w.start) })}</p>
              <p className="muted">{t(`import.warn.${w.kind}`)}</p>
            </div>
          </section>
        ))}
        {deletedBefore}
        {r.added.length > 0 && (
          <p className="muted import-added">
            <CheckCircle2 size={18} className="ok" /> {t('import.savedToAccount')}
          </p>
        )}
        {completed}
        {watchLines}
        <div className="actions">
          <Link to="/" className="button">
            {t('import.toWorkouts')}
          </Link>
          {picker(t('import.pickAnother'), true)}
        </div>
      </>
    )
  }

  return (
    <>
      <h1>{t('screen.import')}</h1>
      {state.kind === 'wrongFolder' && (
        <section className="card bad-border" role="alert">
          <p className="bad card-title">{t('import.wrongFolder')}</p>
          <p className="muted">{t('import.wrongFolderHint')}</p>
        </section>
      )}
      {state.kind === 'error' && (
        <section className="card bad-border" role="alert">
          <p className="bad card-title">{t('import.error')}</p>
          <p className="muted">{t('import.errorHint')}</p>
        </section>
      )}
      {state.kind === 'idle' && (
        <section className="card">
          <ol className="steps">
            <li>{t('import.step1')}</li>
            <li>{t('import.step2')}</li>
            <li>{t('import.step3')}</li>
          </ol>
        </section>
      )}
      {picker(state.kind === 'idle' ? t('import.pick') : t('import.pickAgain'))}
      <p className="muted hint">{t('import.onlyNew')}</p>
      <p className="muted hint">{t('import.browserNote')}</p>
    </>
  )
}
