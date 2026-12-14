import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { duration, type Saved } from '../workouts/stats'
import { useFormat } from '../workouts/useFormat'

// "Delete workout" at the foot of SC-05, with a confirmation that names the workout
// (REQ-016, ADR-022). Needs a connection: the deletion is confirmed by the server.

export type DeleteState = 'idle' | 'busy' | 'failed'

export function DeleteWorkout({ w, online, state, onConfirm }: { w: Saved; online: boolean; state: DeleteState; onConfirm: () => void }) {
  const { t } = useTranslation()
  const f = useFormat()
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <section className="delete-workout">
      <button type="button" className="button danger" disabled={!online} onClick={() => dialog.current?.showModal()}>
        {t('delete.button')}
      </button>
      {!online && <p className="muted hint">{t('delete.needsConnection')}</p>}
      {state === 'failed' && (
        <p className="bad" role="alert">
          {t('delete.failed')}
        </p>
      )}
      <dialog ref={dialog} className="confirm" aria-labelledby="delete-title">
        <h2 id="delete-title">{t('delete.title', { date: f.date(w.start), time: f.time(w.start) })}</h2>
        <p>
          {f.distance(w.distanceM)} · {t('workout.sets', { count: w.sets })} · {t('workouts.lengths', { count: w.lengths })} ·{' '}
          <bdi>{duration(w.totalS)}</bdi>
        </p>
        <p className="muted">{t('delete.body')}</p>
        <p className="muted">{t('delete.notBack')}</p>
        <form method="dialog" className="actions">
          <button type="submit" className="button secondary" autoFocus>
            {t('delete.cancel')}
          </button>
          <button
            type="button"
            className="button danger-fill"
            disabled={state === 'busy'}
            onClick={() => {
              dialog.current?.close()
              onConfirm()
            }}
          >
            {t('delete.confirm')}
          </button>
        </form>
      </dialog>
    </section>
  )
}
