import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { firebase } from '../firebase/config'
import { deleteWorkout } from '../workouts/deleteWorkout'
import { usePrefs } from '../prefs/PrefsContext'
import { AlertTriangle, ArrowDown, ArrowUp, ChevronEnd, ChevronStart, Equal, Info } from '../ui/icons'
import { duration, MIN_EARLIER, minSec, neighbours, pace, shortId, STROKES, swolfVerdict, swum, tabStats, type Saved, type Tab } from '../workouts/stats'
import { MEASURES, type Measure } from '../workouts/progress'
import { AXES, type Axis } from '../workouts/sets'
import { useFormat } from '../workouts/useFormat'
import { useWorkouts } from '../workouts/WorkoutsContext'
import { OfflineBanner } from './Workouts'
import { DeleteWorkout, type DeleteState } from './DeleteWorkout'
import { WorkoutSets } from './WorkoutSets'

// SC-05 Workout (wireframe approved 2026-12-13, ADR-019): header with previous / next,
// the stats of REQ-006, stroke tabs (REQ-007), SWOLF against the owner's own average; the
// set chart and set list (INC-5, ADR-021) in WorkoutSets. Delete comes with INC-6.
// The address keeps the tab, measure (m), axis (x) and open set; previous / next keep all
// but the set.

const TABS: Tab[] = ['all', ...STROKES]

function pick<T extends string>(value: string | null, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback
}

function Metric({ label, value, sub, className }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={`metric ${className ?? ''}`}>
      <span className="muted label">{label}</span>
      <strong>{value}</strong>
      {sub && <span className="muted sub">{sub}</span>}
    </div>
  )
}

function SwolfMetric({ w, all, tab, value }: { w: Saved; all: Saved[]; tab: Tab; value: string }) {
  const { t } = useTranslation()
  const f = useFormat()
  const [open, setOpen] = useState(false)
  const v = swolfVerdict(w, all, tab)
  const pool = f.pool(w.poolM)
  return (
    <button type="button" className="metric swolf" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="muted label">
        {t('workout.stat.swolf')} <Info size={14} />
      </span>
      <strong>{value}</strong>
      {v?.kind === 'tooFew' && (
        <>
          <span className="muted sub">{t('workout.swolf.tooFew')}</span>
          <span className="muted sub small">{t('workout.swolf.tooFewHint', { n: MIN_EARLIER, pool })}</span>
        </>
      )}
      {v && v.kind !== 'tooFew' && (
        <>
          <span className={`verdict ${v.kind}`}>
            {v.kind === 'better' ? <ArrowDown size={16} /> : v.kind === 'worse' ? <ArrowUp size={16} /> : <Equal size={16} />}
            {t(`workout.swolf.${v.kind}`)}
          </span>
          <span className="muted sub small">{t('workout.swolf.average', { value: f.num(v.average, 1) })}</span>
        </>
      )}
      {open && <span className="explain">{t('workout.swolf.explain')}</span>}
    </button>
  )
}

export function Workout() {
  const { t } = useTranslation()
  const { key = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { workouts, error, online } = useWorkouts()
  const { watchNames } = usePrefs()
  const f = useFormat()
  const { user } = useAuth()
  const navigate = useNavigate()
  // Kept here, not in the delete button: the workout leaves the list as soon as the
  // deletion is written, before the server confirms it.
  const [deleting, setDeleting] = useState<{ key: string; state: DeleteState } | null>(null)

  if (!workouts) {
    return error ? (
      <p className="card bad" role="alert">
        {t('workouts.error')}
      </p>
    ) : (
      <p className="muted" aria-busy="true">
        {t('workouts.loading')}
      </p>
    )
  }

  const w = workouts.find((o) => o.key === key)
  if (!w && deleting?.key === key && deleting.state === 'busy') {
    return (
      <p className="muted" aria-busy="true">
        {t('delete.deleting')}
      </p>
    )
  }
  if (!w) {
    return (
      <section className="card">
        <p>{t('workout.notFound')}</p>
        <Link to="/">{t('backHome')}</Link>
      </section>
    )
  }

  const asked = params.get('tab') as Tab | null
  const tab: Tab = asked && TABS.includes(asked) && swum(w, asked) ? asked : 'all'
  const st = tabStats(w, tab)
  const { older, newer } = neighbours(w.key, workouts)
  const measure = pick<Measure>(params.get('m'), MEASURES, 'pace')
  const axis = pick<Axis>(params.get('x'), AXES, 'distance')
  const openSet = Number(params.get('set')) || null
  // Only what differs from the defaults goes in the address.
  const address = (o: { tab: Tab; m: Measure; x: Axis; set: number | null }) => {
    const q: Record<string, string> = {}
    if (o.tab !== 'all') q.tab = o.tab
    if (o.m !== 'pace') q.m = o.m
    if (o.x !== 'distance') q.x = o.x
    if (o.set !== null) q.set = String(o.set)
    return q
  }
  const now = { tab, m: measure, x: axis, set: openSet }
  const change = (c: Partial<typeof now>) => setParams(address({ ...now, ...c }), { replace: true })
  const kept = new URLSearchParams(address({ ...now, set: null })).toString()
  const keepTab = kept ? `?${kept}` : ''
  const watch = watchNames[w.deviceId] || t('settings.watchUnnamed', { id: shortId(w.deviceId) })
  const p = pace(st, f.units)
  const dec = (v: number) => f.num(v, 1)
  const pool = f.pool(w.poolM)

  return (
    <>
      <OfflineBanner />
      <header className="workout-head">
        {older ? (
          <Link to={`/workouts/${older.key}${keepTab}`} className="icon-button" aria-label={t('workout.previous')} title={t('workout.previous')}>
            <ChevronStart size={24} />
          </Link>
        ) : (
          <span className="icon-button" aria-hidden />
        )}
        <div className="title">
          <h1>
            {f.weekday(w.start)} {f.date(w.start)} · <bdi>{f.time(w.start)}</bdi>
          </h1>
          <p className="muted">
            {watch} · {t('workout.sets', { count: w.sets })} · {t('workouts.lengths', { count: w.lengths })}
          </p>
          {w.summaryOnly && <p className="summary-only">{t('workout.summaryOnly')}</p>}
        </div>
        {newer ? (
          <Link to={`/workouts/${newer.key}${keepTab}`} className="icon-button" aria-label={t('workout.next')} title={t('workout.next')}>
            <ChevronEnd size={24} />
          </Link>
        ) : (
          <span className="icon-button" aria-hidden />
        )}
      </header>

      {w.warnings.map((k) => (
        <p className="warn-line" key={k}>
          <AlertTriangle size={18} className="warn" /> <span className="muted">{t(`import.warn.${k}`)}</span>
        </p>
      ))}

      <div className="tabs" role="tablist" aria-label={t('workout.strokes')}>
        {TABS.map((k) => {
          const can = swum(w, k)
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={k === tab}
              disabled={!can}
              title={can ? undefined : t('workout.notSwum')}
              className={k === 'all' ? undefined : `stroke-${k}`}
              onClick={() => change({ tab: k, set: null })}
            >
              {t(`workout.tabs.${k}`)}
            </button>
          )
        })}
      </div>

      <div className="metrics" role="tabpanel" aria-label={t(`workout.tabs.${tab}`)}>
        <Metric
          label={t('workout.stat.distance')}
          value={f.distance(st.distanceM)}
          sub={tab === 'all' ? undefined : t('workouts.lengths', { count: st.lengths })}
        />
        {st.share !== null && <Metric label={t('workout.stat.share')} value={`${f.num(st.share * 100)}%`} sub={t('workout.shareOf')} />}
        <Metric label={t('workout.stat.pace')} value={p === null ? '–' : <bdi>{minSec(p)}</bdi>} sub={f.per100} />
        <Metric label={t('workout.stat.swim')} value={<bdi>{duration(st.swimS)}</bdi>} />
        {st.totalS !== null && <Metric label={t('workout.stat.total')} value={<bdi>{duration(st.totalS)}</bdi>} />}
        {st.restS !== null && <Metric label={t('workout.stat.rest')} value={<bdi>{duration(st.restS)}</bdi>} />}
        {tab === 'all' && <Metric label={t('workout.stat.pool')} value={pool} />}
        <Metric label={t('workout.stat.spl')} value={dec(st.strokesPerLength)} />
        <Metric label={t('workout.stat.dps')} value={st.mPerStroke === null ? '–' : f.distance(st.mPerStroke, 2)} />
        {st.swolf === null ? (
          <Metric label={t('workout.stat.swolf')} value="–" />
        ) : (
          <SwolfMetric w={w} all={workouts} tab={tab} value={dec(st.swolf)} />
        )}
        {/* Over Bluetooth the watch gives no calories per stroke (ADR-029). */}
        <Metric
          label={t('workout.stat.calories')}
          value={w.summaryOnly && tab !== 'all' ? '–' : f.num(st.calories)}
          sub={t('workout.kcalUnit')}
        />
      </div>

      {w.summaryOnly ? (
        <p className="card note summary-only-note">
          <Info size={20} /> <span className="muted">{t('workout.summaryOnlyNote')}</span>
        </p>
      ) : (
        <WorkoutSets w={w} tab={tab} measure={measure} axis={axis} open={openSet} onChange={change} />
      )}

      <DeleteWorkout
        w={w}
        online={online}
        state={deleting?.key === w.key ? deleting.state : 'idle'}
        onConfirm={() => {
          if (!user) return
          const gone = { key: w.key, start: w.start, distanceM: w.distanceM }
          setDeleting({ key: gone.key, state: 'busy' })
          deleteWorkout(firebase().db, user.uid, gone.key, gone).then(
            () => void navigate('/', { state: { deleted: gone.start } }),
            () => setDeleting({ key: gone.key, state: 'failed' }),
          )
        }}
      />
    </>
  )
}
