import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Reminders } from '../profile/Reminders'
import { WifiOff } from '../ui/icons'
import { byMonth, duration } from '../workouts/stats'
import { useFormat } from '../workouts/useFormat'
import { useWorkouts } from '../workouts/WorkoutsContext'

// SC-03 Workout list, the home screen (wireframe approved 2026-12-13, ADR-019):
// months newest first; loading, empty (explains import) and offline (saved on the device).
// Reminders at the top when they are due (ADR-025).

export function OfflineBanner() {
  const { t } = useTranslation()
  const { online } = useWorkouts()
  if (online) return null
  return (
    <p className="banner" role="status">
      <WifiOff size={18} /> {t('workouts.offline')}
    </p>
  )
}

/** After a deletion the workout screen comes back here and says which workout went (ADR-022). */
function DeletedNote() {
  const { t } = useTranslation()
  const f = useFormat()
  const deleted = (useLocation().state as { deleted?: string } | null)?.deleted
  if (!deleted) return null
  return (
    <p className="card ok-note" role="status">
      {t('delete.done', { date: f.date(deleted) })}
    </p>
  )
}

export function Workouts() {
  const { t } = useTranslation()
  const { workouts, error } = useWorkouts()
  const f = useFormat()

  if (!workouts) {
    return (
      <>
        <h1>{t('screen.workouts')}</h1>
        {error ? (
          <p className="card bad" role="alert">
            {t('workouts.error')}
          </p>
        ) : (
          <p className="muted" aria-busy="true">
            {t('workouts.loading')}
          </p>
        )}
      </>
    )
  }

  if (!workouts.length) {
    return (
      <>
        <h1>{t('screen.workouts')}</h1>
        <OfflineBanner />
        <DeletedNote />
        <Reminders />
        <section className="card empty">
          <h2 className="card-title">{t('workouts.emptyTitle')}</h2>
          <p className="muted">{t('workouts.emptyBody')}</p>
          <Link to="/import" className="button">
            {t('workouts.toImport')}
          </Link>
        </section>
      </>
    )
  }

  return (
    <>
      <h1>{t('screen.workouts')}</h1>
      <OfflineBanner />
      <DeletedNote />
      <Reminders />
      {byMonth(workouts).map((m) => (
        <section key={m.key} className="month" aria-labelledby={`month-${m.key}`}>
          <h2 id={`month-${m.key}`} className="month-head">
            <span>{f.month(m.key)}</span>
            <span className="muted">
              {t('workouts.monthCount', { count: m.workouts.length })} · {f.distance(m.distanceM)}
            </span>
          </h2>
          <ul className="workout-list">
            {m.workouts.map((w) => (
              <li key={w.key}>
                <Link to={`/workouts/${w.key}`} className="workout-row">
                  <span className="when">
                    <span className="muted">{f.weekday(w.start)}</span> {f.date(w.start)} · <bdi>{f.time(w.start)}</bdi>
                  </span>
                  <strong className="dist">{f.distance(w.distanceM)}</strong>
                  <span className="muted facts">
                    {t('workouts.lengths', { count: w.lengths })} · <bdi>{duration(w.totalS)}</bdi> · {t('workouts.kcal', { value: f.num(w.calories) })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
