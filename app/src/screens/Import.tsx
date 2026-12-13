import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { runImport, WrongFolderError, type ImportReport, type PickedFile, type Progress } from '../import/importer'
import { usePrefs } from '../prefs/PrefsContext'

// SC-05 Import from the watch (wireframe approved 2026-12-13, ADR-018): start, in progress,
// report, wrong folder / nothing new. Picking a folder needs a PC browser (Chrome or Edge).

type IconProps = { size?: number; className?: string; 'aria-hidden'?: boolean }
const Svg = ({ size = 20, className, children }: IconProps & { children: ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
    {children}
  </svg>
)
const XCircle = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="10" />
    <path d="m15 9-6 6M9 9l6 6" />
  </Svg>
)
const AlertTriangle = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4M12 17h.01" />
  </Svg>
)
const CheckCircle2 = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </Svg>
)

type State =
  | { kind: 'idle' }
  | { kind: 'busy'; progress: Progress }
  | { kind: 'done'; report: ImportReport }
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
    if (!files?.length || !user) return
    const picked = toPicked(files)
    e.target.value = ''
    setState({ kind: 'busy', progress: { phase: 'reading' } })
    try {
      const report = await runImport(firebase().db, user.uid, picked, (progress) => setState({ kind: 'busy', progress }))
      setState({ kind: 'done', report })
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

  if (isPhone()) {
    return (
      <>
        <h1>{t('screen.import')}</h1>
        <section className="card">
          <p>{t('import.phone')}</p>
          <p className="muted hint">{t('import.phoneHint')}</p>
        </section>
      </>
    )
  }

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
    if (!r.added.length && !r.failed.length) {
      return (
        <>
          <h1>{t('screen.import')}</h1>
          <section className="card">
            <h2 className="card-title">{t('import.nothingNew')}</h2>
            <p className="muted">{t('import.allImported', { count: r.alreadyImported })}</p>
          </section>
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
            <XCircle aria-hidden size={20} className="bad" />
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
            <AlertTriangle aria-hidden size={20} className="warn" />
            <div>
              <p className="warn">{t('import.warnTitle', { date: formatDate(w.start) })}</p>
              <p className="muted">{t(`import.warn.${w.kind}`)}</p>
            </div>
          </section>
        ))}
        {r.added.length > 0 && (
          <p className="muted import-added">
            <CheckCircle2 aria-hidden size={18} className="ok" /> {t('import.savedToAccount')}
          </p>
        )}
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
