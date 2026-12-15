import { collection, limit, onSnapshot, query } from 'firebase/firestore'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { resetData, ResetStopped, type ResetProgress } from '../workouts/resetData'
import { useWorkouts } from '../workouts/WorkoutsContext'

// Settings › Reset data (REQ-020, ADR-024): deletes every workout of the account after a
// typed confirmation; the account, settings and watch names stay.

type State = 'idle' | 'busy' | 'done' | 'stopped'

/** Whether import or deleted-workout records are left (for a reset that stopped after the workouts). */
function useLeftovers(uid: string | undefined): boolean {
  const [left, setLeft] = useState<Record<string, boolean>>({})
  useEffect(() => {
    if (!uid) return
    const { db } = firebase()
    const stops = ['imports', 'deleted', 'weights'].map((name) =>
      onSnapshot(
        query(collection(db, 'users', uid, name), limit(1)),
        (snap) => setLeft((l) => ({ ...l, [name]: !snap.empty })),
        () => {},
      ),
    )
    return () => stops.forEach((s) => s())
  }, [uid])
  return Object.values(left).some(Boolean)
}

export function ResetData() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { workouts, online } = useWorkouts()
  const leftovers = useLeftovers(user?.uid)
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<State>('idle')
  const [progress, setProgress] = useState<ResetProgress>({ done: 0, total: 0 })
  const [typed, setTyped] = useState('')

  const list = workouts ?? []
  const sets = list.reduce((a, w) => a + w.sets, 0)
  const lengths = list.reduce((a, w) => a + w.lengths, 0)
  const counts = t('reset.counts', {
    workouts: t('workouts.monthCount', { count: list.length }),
    sets: t('workout.sets', { count: sets }),
    lengths: t('workouts.lengths', { count: lengths }),
  })
  const word = t('reset.word')
  const ready = typed.trim().toLocaleUpperCase() === word.toLocaleUpperCase()
  const nothing = !list.length && !leftovers

  function open() {
    setTyped('')
    setState('idle')
    dialog.current?.showModal()
    input.current?.focus()
  }

  async function run() {
    if (!user) return
    setState('busy')
    setProgress({ done: 0, total: list.length })
    try {
      await resetData(firebase().db, user.uid, setProgress)
      setState('done')
    } catch (err) {
      if (err instanceof ResetStopped) setProgress(err.progress)
      setState('stopped')
    }
    dialog.current?.close()
  }

  function toExport() {
    dialog.current?.close()
    const button = document.getElementById('export-csv')
    button?.scrollIntoView({ block: 'center' })
    button?.focus()
  }

  return (
    <section className="card reset-data">
      <h2 className="card-title">{t('reset.title')}</h2>
      {workouts === null && state === 'idle' ? null : state === 'done' ? (
        <p className="ok" role="status">
          {t('reset.done')}
        </p>
      ) : nothing && state !== 'stopped' ? (
        <p className="muted">{t('reset.none')}</p>
      ) : (
        <>
          <p className="muted">{list.length ? t('reset.what', { counts }) : t('reset.leftovers')}</p>
          {state === 'stopped' ? (
            <>
              <p className="bad" role="alert">
                {t('reset.stopped', { done: progress.done, total: progress.total })}
              </p>
              <button type="button" className="button danger" disabled={!online} onClick={() => void run()}>
                {t('reset.continue')}
              </button>
            </>
          ) : (
            <button type="button" className="button danger" disabled={!online} onClick={open}>
              {t('reset.button')}
            </button>
          )}
          {!online && <p className="muted hint">{t('reset.needsConnection')}</p>}
        </>
      )}

      <dialog
        ref={dialog}
        className="confirm"
        aria-labelledby="reset-title"
        onCancel={(e) => {
          if (state === 'busy') e.preventDefault()
        }}
      >
        <h2 id="reset-title">{t('reset.dialogTitle')}</h2>
        {state === 'busy' ? (
          <div role="status">
            <p>{t('reset.busy', { done: progress.done, total: progress.total })}</p>
            <progress max={progress.total || 1} value={progress.done} />
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (ready) void run()
            }}
          >
            <p className="reset-counts">{counts}</p>
            <p className="muted">{t('reset.body')}</p>
            <p className="muted">
              {t('reset.keepCopy')}{' '}
              <button type="button" className="link" onClick={toExport}>
                {t('settings.export')}
              </button>
            </p>
            <label className="field">
              <span>{t('reset.type', { word })}</span>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} ref={input} />
            </label>
            <div className="actions">
              <button type="button" className="button secondary" onClick={() => dialog.current?.close()}>
                {t('reset.cancel')}
              </button>
              <button type="submit" className="button danger-fill" disabled={!ready || !online}>
                {t('reset.confirm')}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  )
}
