import { useMemo, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { BarElement, CategoryScale, Chart, LinearScale, LineElement, PointElement, Tooltip, type ChartOptions } from 'chart.js'
import { Bar, Line } from 'react-chartjs-2'
import { distanceIn } from '../decoder/metrics'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Equal } from '../ui/icons'
import { useWeights } from '../profile/useWeights'
import { weightIn, type WeightPoint } from '../profile/watch'
import {
  average,
  inPeriod,
  localIso,
  periodStart,
  LOWER_IS_BETTER,
  MEASURES,
  MIN_STROKE_M,
  PERIODS,
  pools,
  series,
  verdict,
  volume,
  type Bucketing,
  type Measure,
  type Point,
} from '../workouts/progress'
import { MIN_EARLIER, minSec, samePool, STROKES, type Tab } from '../workouts/stats'
import { useFormat } from '../workouts/useFormat'
import { useWorkouts } from '../workouts/WorkoutsContext'
import { OfflineBanner } from './Workouts'

// SC-08 Progress (wireframe approved 2026-12-14, ADR-020; CR-003): period, stroke and pool
// pickers kept in the address; pace, SWOLF, distance per stroke and strokes per length over
// time, one point per workout; training volume per month or week. Weight over time from
// the watch's settings, following the period only (ADR-027).

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Tooltip)

const STROKE_TABS: Tab[] = ['all', ...STROKES]
const BUCKETINGS: Bucketing[] = ['month', 'week']

function pick<T extends string>(value: string | null, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback
}

// Canvas cannot read CSS variables, so the theme's colours are read from the page and read
// again when the theme or the direction changes.
const watchPage = (changed: () => void) => {
  const o = new MutationObserver(changed)
  o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'dir'] })
  return () => o.disconnect()
}
const pageKey = () => `${document.documentElement.dataset.theme ?? ''}|${document.documentElement.dir}`

function useColours() {
  const key = useSyncExternalStore(watchPage, pageKey)
  return useMemo(() => {
    const css = getComputedStyle(document.documentElement)
    const v = (name: string) => css.getPropertyValue(name).trim()
    return { rtl: key.endsWith('|rtl'), line: v('--primary'), muted: v('--text-muted'), grid: v('--border'), text: v('--text') }
  }, [key])
}
type Colours = ReturnType<typeof useColours>

function Choice<T extends string>(props: { label: string; options: readonly T[]; value: T; text: (o: T) => string; onChange: (o: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={props.label}>
      <span className="muted">{props.label}</span>
      <div className="chips">
        {props.options.map((o) => (
          <button key={o} type="button" aria-pressed={o === props.value} onClick={() => props.onChange(o)}>
            {props.text(o)}
          </button>
        ))}
      </div>
    </div>
  )
}

function MeasureCard({ measure, points, format, colours }: { measure: Measure; points: Point[]; format: (v: number) => string; colours: Colours }) {
  const { t, i18n } = useTranslation()
  const f = useFormat()
  const [selected, setSelected] = useState(points.length - 1)
  const latest = points[points.length - 1]!
  const chosen = points[selected] ?? latest
  const v = verdict(points, measure)
  const avg = average(points)
  const title = t(`progress.measure.${measure}`)
  const lower = LOWER_IS_BETTER[measure]

  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    layout: { padding: { right: 28 } },
    interaction: { mode: 'nearest', axis: 'x', intersect: false },
    onClick: (_e, els) => {
      const el = els.find((e) => e.datasetIndex === 0)
      if (el) setSelected(el.index)
    },
    plugins: { legend: { display: false }, tooltip: { enabled: false } },
    scales: {
      x: { grid: { display: false }, ticks: { color: colours.muted, maxRotation: 0, autoSkip: true, maxTicksLimit: 4, autoSkipPadding: 16 } },
      y: {
                grid: { color: colours.grid },
        ticks: {
          color: colours.muted,
          maxTicksLimit: 5,
          callback: (value) => (measure === 'pace' ? format(Number(value)) : f.num(Number(value), measure === 'perStroke' ? 2 : 1)),
        },
      },
    },
  }
  const data = {
    labels: points.map((p) => f.date(p.start)),
    datasets: [
      {
        data: points.map((p) => p.value),
        borderColor: colours.line,
        backgroundColor: colours.line,
        borderWidth: 2,
        pointRadius: points.map((_, i) => (i === selected ? 6 : 3)),
        pointHoverRadius: 6,
      },
      {
        data: points.map(() => avg),
        borderColor: colours.muted,
        borderWidth: 1.5,
        borderDash: [6, 4],
        pointRadius: 0,
        pointHitRadius: 0,
      },
    ],
  }

  return (
    <section className="card progress-card" aria-label={title}>
      <h2 className="card-title">{title}</h2>
      <p className="headline">
        <strong>{format(latest.value)}</strong>
        {v && v.kind !== 'tooFew' && (
          <span className={`verdict ${v.kind}`}>
            {v.kind === 'usual' ? <Equal size={16} /> : (v.kind === 'better') === lower ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
            {t(`workout.swolf.${v.kind}`)}
          </span>
        )}
      </p>
      <p className="muted small">
        {t('progress.latest')} · {t('progress.average', { value: format(avg) })} · {t(lower ? 'progress.lower' : 'progress.higher')}
      </p>
      {v?.kind === 'tooFew' && <p className="muted small">{t('progress.tooFew', { n: MIN_EARLIER })}</p>}
      <div className="chart">
        <Line
          data={data}
          options={options}
          role="img"
          aria-label={t('progress.chartLabel', {
            measure: title,
            workouts: t('workouts.monthCount', { count: points.length }),
            from: f.date(points[0]!.start),
            to: f.date(latest.start),
            latest: format(latest.value),
          })}
        />
      </div>
      <div className="point-pick">
        <button type="button" className="icon-button" aria-label={t('progress.earlier')} title={t('progress.earlier')} disabled={selected <= 0} onClick={() => setSelected(selected - 1)}>
          <ChevronLeft size={20} />
        </button>
        <span className="point" aria-live="polite" dir={i18n.dir()}>
          <bdi>{f.date(chosen.start)}</bdi> · <strong>{format(chosen.value)}</strong>
        </span>
        <Link to={`/workouts/${chosen.key}`} dir={i18n.dir()}>
          {t('progress.openWorkout')}
        </Link>
        <button
          type="button"
          className="icon-button"
          aria-label={t('progress.later')}
          title={t('progress.later')}
          disabled={selected >= points.length - 1}
          onClick={() => setSelected(selected + 1)}
        >
          <ChevronRight size={20} />
        </button>
      </div>
    </section>
  )
}

function VolumeCard(props: { by: Bucketing; onBy: (b: Bucketing) => void; buckets: ReturnType<typeof volume>; totalM: number; count: number; colours: Colours }) {
  const { t } = useTranslation()
  const f = useFormat()
  const { buckets, colours, by } = props
  const label = (key: string) => (by === 'month' ? f.monthShort(key) : f.date(key))
  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    layout: { padding: { right: 28 } },
    plugins: {
      legend: { display: false },
      tooltip: {
        rtl: colours.rtl,
        callbacks: {
          title: (items) => {
            const key = buckets[items[0]?.dataIndex ?? 0]!.key
            return by === 'month' ? f.month(key) : t('progress.weekOf', { date: f.date(key) })
          },
          label: (item) => {
            const b = buckets[item.dataIndex]!
            return `${f.distance(b.distanceM)} · ${t('workouts.monthCount', { count: b.count })}`
          },
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: colours.muted, maxRotation: 0, autoSkip: true, maxTicksLimit: 6, autoSkipPadding: 16 } },
      y: { beginAtZero: true, grid: { color: colours.grid }, ticks: { color: colours.muted, maxTicksLimit: 5, callback: (value) => f.num(Number(value)) } },
    },
  }
  const data = {
    labels: buckets.map((b) => label(b.key)),
    datasets: [
      {
        data: buckets.map((b) => distanceIn(b.distanceM, f.units)),
        backgroundColor: buckets.map((b) => (b.count ? colours.line : colours.grid)),
        minBarLength: 2,
        maxBarThickness: 24,
        borderRadius: 3,
      },
    ],
  }
  const byText = t(by === 'month' ? 'progress.byMonth' : 'progress.byWeek').toLocaleLowerCase()
  return (
    <section className="card progress-card wide" aria-label={t('progress.volume')}>
      <div className="card-head">
        <h2 className="card-title">{t('progress.volume')}</h2>
        <Choice
          label={t('progress.bucketing')}
          options={BUCKETINGS}
          value={by}
          text={(o) => t(o === 'month' ? 'progress.byMonth' : 'progress.byWeek')}
          onChange={props.onBy}
        />
      </div>
      <p className="headline">
        <strong>{f.distance(props.totalM)}</strong>
        <span className="muted">{t('workouts.monthCount', { count: props.count })}</span>
      </p>
      <div className="chart tall">
        <Bar
          data={data}
          options={options}
          role="img"
          aria-label={t('progress.volumeLabel', {
            by: byText,
            from: label(buckets[0]!.key),
            to: label(buckets[buckets.length - 1]!.key),
            total: f.distance(props.totalM),
          })}
        />
      </div>
    </section>
  )
}

/** The weight tracking in the chosen period (ADR-027): no better or worse direction. */
function WeightCard({ points, period, now, colours }: { points: WeightPoint[]; period: (typeof PERIODS)[number]; now: Date; colours: Colours }) {
  const { t } = useTranslation()
  const f = useFormat()
  const latestAll = points[points.length - 1]!
  const unit = latestAll.weightUnit
  const from = periodStart(period, now)
  const shown = points.filter((p) => from === null || localIso(new Date(p.at)) >= from)
  const day = (p: WeightPoint) => f.date(localIso(new Date(p.at)))
  const title = t('progress.weight.title')

  if (!shown.length) {
    return (
      <section className="card progress-card weight-card" aria-label={title}>
        <h2 className="card-title">{title}</h2>
        <p className="muted">{t('progress.weight.none', { date: day(latestAll), latest: f.weight(weightIn(latestAll, unit), unit) })}</p>
      </section>
    )
  }
  const first = shown[0]!
  const latest = shown[shown.length - 1]!
  const value = (p: WeightPoint) => weightIn(p, unit)
  const change = Math.round((value(latest) - value(first)) * 10) / 10
  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    layout: { padding: { right: 28 } },
    plugins: { legend: { display: false }, tooltip: { enabled: false } },
    scales: {
      x: { grid: { display: false }, ticks: { color: colours.muted, maxRotation: 0, autoSkip: true, maxTicksLimit: 4, autoSkipPadding: 16 } },
      y: { grid: { color: colours.grid }, grace: 1, ticks: { color: colours.muted, maxTicksLimit: 5, callback: (v) => f.num(Number(v), Number.isInteger(Number(v)) ? 0 : 1) } },
    },
  }
  const data = {
    labels: shown.map(day),
    datasets: [{ data: shown.map(value), borderColor: colours.line, backgroundColor: colours.line, borderWidth: 2, pointRadius: 3 }],
  }
  return (
    <section className="card progress-card weight-card" aria-label={title}>
      <h2 className="card-title">{title}</h2>
      <p className="headline">
        <strong>{f.weight(value(latest), unit)}</strong>
      </p>
      {shown.length === 1 ? (
        <p className="muted small">{t('progress.weight.one')}</p>
      ) : (
        <>
          <p className="muted small">
            {change === 0
              ? t('progress.weight.same', { date: day(first) })
              : t(change > 0 ? 'progress.weight.up' : 'progress.weight.down', { value: f.weight(Math.abs(change), unit), date: day(first) })}
          </p>
          <div className="chart">
            <Line
              data={data}
              options={options}
              role="img"
              aria-label={t('progress.weight.chartLabel', { count: shown.length, from: day(first), to: day(latest), latest: f.weight(value(latest), unit) })}
            />
          </div>
        </>
      )}
      <p className="muted small">{t('progress.weight.hint')}</p>
    </section>
  )
}

export function Progress() {
  const { t, i18n } = useTranslation()
  const { workouts, error } = useWorkouts()
  const [params, setParams] = useSearchParams()
  const f = useFormat()
  const colours = useColours()
  const [now] = useState(() => new Date())
  const weights = useWeights()

  if (!workouts) {
    return (
      <>
        <h1>{t('screen.progress')}</h1>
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
        <h1>{t('screen.progress')}</h1>
        <OfflineBanner />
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

  const period = pick(params.get('period'), PERIODS, 'all')
  const tab = pick(params.get('stroke'), STROKE_TABS, 'free')
  const by = pick(params.get('by'), BUCKETINGS, 'month')
  const allPools = pools(workouts)
  const asked = Number(params.get('pool'))
  const poolM = allPools.find((p) => samePool(p.poolM, asked))?.poolM ?? allPools[0]!.poolM
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    next.set(key, value)
    setParams(next, { replace: true })
  }

  const list = inPeriod(workouts, period, now)
  const newest = [...workouts].sort((a, b) => b.startEpoch - a.startEpoch)[0]!
  const format: Record<Measure, (v: number) => string> = {
    pace: (v) => minSec(v),
    swolf: (v) => f.num(v, 1),
    perStroke: (v) => `${f.num(v, 2)} ${f.unit}`,
    strokes: (v) => f.num(v, 1),
  }
  const charts = MEASURES.map((m) => ({ m, points: series(list, m, tab, poolM, f.units) }))
  const strokeName = t(`workout.tabs.${tab}`).toLocaleLowerCase(i18n.language)
  const reset = `${period}|${tab}|${poolM}|${f.units}`
  const weightCard = weights?.length ? <WeightCard points={weights} period={period} now={now} colours={colours} /> : null

  return (
    <>
      <h1>{t('screen.progress')}</h1>
      <OfflineBanner />
      <div className="pickers">
        <Choice label={t('progress.period')} options={PERIODS} value={period} text={(o) => t(`progress.periods.${o}`)} onChange={(o) => set('period', o)} />
        <Choice label={t('progress.stroke')} options={STROKE_TABS} value={tab} text={(o) => t(`workout.tabs.${o}`)} onChange={(o) => set('stroke', o)} />
        {allPools.length > 1 && (
          <Choice
            label={t('progress.pool')}
            options={allPools.map((p) => String(p.poolM))}
            value={String(poolM)}
            text={(o) => f.pool(Number(o))}
            onChange={(o) => set('pool', o)}
          />
        )}
      </div>

      {!list.length ? (
        <>
          <p className="card">{t('progress.emptyPeriod', { date: f.date(newest.start) })}</p>
          {weightCard && <div className="progress-grid">{weightCard}</div>}
        </>
      ) : (
        <>
          <p className="muted summary">
            {t('progress.summary', { count: list.length, from: f.date(list[0]!.start), to: f.date(list[list.length - 1]!.start) })}
            {allPools.length === 1 && <> · {t('progress.inPool', { pool: f.pool(poolM) })}</>}
          </p>
          <div className="progress-grid">
            {charts.every((c) => !c.points.length) ? (
              <p className="card wide">
                {tab === 'all'
                  ? t('progress.noPool', { pool: f.pool(poolM) })
                  : t('progress.noStroke', { min: f.distance(MIN_STROKE_M), stroke: strokeName })}
              </p>
            ) : (
              charts.map(({ m, points }) =>
                points.length ? <MeasureCard key={`${m}|${reset}`} measure={m} points={points} format={format[m]} colours={colours} /> : null,
              )
            )}
            <VolumeCard
              by={by}
              onBy={(b) => set('by', b)}
              buckets={volume(workouts, period, by, now, i18n.language === 'he' ? 0 : 1)}
              totalM={list.reduce((a, w) => a + w.distanceM, 0)}
              count={list.length}
              colours={colours}
            />
            {weightCard}
          </div>
        </>
      )}
    </>
  )
}
