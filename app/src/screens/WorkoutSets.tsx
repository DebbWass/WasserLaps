import { doc, onSnapshot } from 'firebase/firestore'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { distanceIn } from '../decoder/metrics'
import { firebase } from '../firebase/config'
import type { DetailDoc } from '../import/workoutDocs'
import { ChevronLeft, ChevronRight } from '../ui/icons'
import { LOWER_IS_BETTER, MEASURES, measureOf, type Measure } from '../workouts/progress'
import { AXES, NUMBER_STEPS, onTab, partsOn, setRows, strokesOf, swimMeasure, ticks, TIME_STEPS, type Axis, type Part, type PartStroke, type SetRow } from '../workouts/sets'
import { duration, minSec, type Saved, type Tab } from '../workouts/stats'
import { useFormat } from '../workouts/useFormat'

// The chart and set list of SC-05 (wireframe approved 2026-12-14, ADR-021; REQ-008,
// REQ-009, AC-004): a bar per set coloured by stroke, a mixed set split into its strokes in
// the order swum, a dashed line for the workout's own value; the set list below, where a
// set opens its lengths in place. The chart runs left to right in both languages (ADR-011).
// Drawn as SVG: its bars have different widths (the set's distance or time).

type Detail = { key: string; detail: DetailDoc | null; failed: boolean }

/** The workout's sets and lengths, read when it opens (kept on the device like the rest). */
function useDetail(key: string): { detail: DetailDoc | null; state: 'loading' | 'ready' | 'failed' } {
  const { user } = useAuth()
  const uid = user?.uid
  const [got, setGot] = useState<Detail | null>(null)
  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      doc(firebase().db, 'users', uid, 'workouts', key, 'detail', 'data'),
      // With metadata changes: when the device already knows the document is missing (the
      // background fetch of every workout's sets, ADR-022), the server's answer changes
      // nothing but "from cache", and would otherwise never arrive here.
      { includeMetadataChanges: true },
      (snap) => {
        // Not on the device yet while online: wait for the server.
        if (!snap.exists() && snap.metadata.fromCache && navigator.onLine) return
        setGot({ key, detail: snap.exists() ? (snap.data() as DetailDoc) : null, failed: !snap.exists() })
      },
      () => setGot({ key, detail: null, failed: true }),
    )
  }, [uid, key])
  const mine = got?.key === key ? got : null
  return { detail: mine?.detail ?? null, state: !mine ? 'loading' : mine.failed ? 'failed' : 'ready' }
}

function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const o = new ResizeObserver(() => setWidth(el.clientWidth))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, width]
}

function Swatches({ strokes }: { strokes: PartStroke[] }) {
  return (
    <span className="swatches" aria-hidden>
      {strokes.map((s, i) => (
        <span key={i} className={`swatch stroke-${s}`} />
      ))}
    </span>
  )
}

interface ChartProps {
  rows: SetRow[]
  parts: Part[]
  measure: Measure
  axis: Axis
  line: number | null
  open: number | null
  onOpen: (n: number) => void
  format: (v: number) => string
  label: string
}

const H = 210
const M = { left: 46, right: 12, top: 18, bottom: 26 }

function SetChart({ rows, parts, measure, axis, line, open, onOpen, format, label }: ChartProps) {
  const f = useFormat()
  const [ref, width] = useWidth<HTMLDivElement>()
  const all = rows.flatMap((r) => r.parts)
  const last = all[all.length - 1]
  const lastRow = rows[rows.length - 1]
  const xOf = (p: Part, end: boolean) =>
    axis === 'distance' ? distanceIn(p.fromM + (end ? p.distanceM : 0), f.units) : p.startS + (end ? p.durationS : 0)
  const xEnd = axis === 'distance' ? (last ? xOf(last, true) : 0) : lastRow ? lastRow.startS + lastRow.durationS : 0
  const values = parts.map((p) => swimMeasure(p, measure, f.units))
  const top = Math.max(line ?? 0, ...values.map((v) => v ?? 0))
  const yTicks = ticks(top * 1.05, measure === 'pace' ? TIME_STEPS : NUMBER_STEPS)
  const yMax = yTicks[yTicks.length - 1] || 1
  const xTicks = ticks(xEnd, axis === 'time' ? TIME_STEPS : NUMBER_STEPS, width < 420 ? 3 : 5).filter((v) => v <= xEnd * 1.02)
  const w = Math.max(width, 200)
  const X = (v: number) => M.left + ((w - M.left - M.right) * v) / (xEnd || 1)
  const Y = (v: number) => M.top + (H - M.top - M.bottom) * (1 - v / yMax)
  const yText = (v: number) => (measure === 'pace' ? minSec(v) : f.num(v, measure === 'perStroke' && yMax < 5 ? 1 : 0))

  return (
    <div className="set-chart" ref={ref} dir="ltr">
      {width > 0 && (
        <svg width={w} height={H} role="img" aria-label={label}>
          {yTicks.map((v) => (
            <g key={v}>
              <line className="grid" x1={M.left} x2={w - M.right} y1={Y(v)} y2={Y(v)} />
              <text className="tick" x={M.left - 6} y={Y(v) + 4} textAnchor="end">
                {yText(v)}
              </text>
            </g>
          ))}
          {xTicks.map((v) => (
            <text key={v} className="tick" x={X(v)} y={H - 8} textAnchor={v === 0 ? 'start' : 'middle'}>
              {axis === 'time' ? minSec(v) : f.num(v)}
            </text>
          ))}
          {parts.map((p, i) => {
            const v = values[i]
            if (v === null || v === undefined) return null
            const x0 = X(xOf(p, false))
            const x1 = X(xOf(p, true))
            return (
              <rect
                key={`${p.set}-${p.startS}`}
                data-set={p.set}
                data-stroke={p.stroke}
                className={`bar stroke-${p.stroke}${open !== null && open !== p.set ? ' dim' : ''}`}
                x={x0}
                y={Y(v)}
                width={Math.max(2, x1 - x0 - 1)}
                height={Math.max(1, Y(0) - Y(v))}
                onClick={() => onOpen(p.set)}
              />
            )
          })}
          {line !== null && (
            <g className="average">
              <line x1={M.left} x2={w - M.right} y1={Y(line)} y2={Y(line)} />
              <text x={w - M.right} y={Y(line) - 5} textAnchor="end">
                {format(line)}
              </text>
            </g>
          )}
        </svg>
      )}
      <p className="axis-name muted small">{axis === 'time' ? 'min' : f.unit}</p>
    </div>
  )
}

export function WorkoutSets({ w, tab, measure, axis, open, onChange }: {
  w: Saved
  tab: Tab
  measure: Measure
  axis: Axis
  open: number | null
  onChange: (changes: { m?: Measure; x?: Axis; set?: number | null }) => void
}) {
  const { t, i18n } = useTranslation()
  const f = useFormat()
  const { detail, state } = useDetail(w.key)

  if (state === 'loading')
    return (
      <p className="card muted" aria-busy="true">
        {t('sets.loading')}
      </p>
    )
  if (!detail)
    return (
      <p className="card bad" role="alert">
        {t('sets.failed')}
      </p>
    )

  const rows = setRows(detail)
  const shown = rows.filter((r) => onTab(r, tab))
  const parts = partsOn(rows, tab)
  const line = measureOf(w, measure, tab, f.units)
  const format = (v: number) => (measure === 'pace' ? minSec(v) : f.num(v, measure === 'perStroke' ? 2 : 1))
  const unitOf = (m: Measure) => (m === 'pace' ? f.per100 : m === 'perStroke' ? t('sets.perStrokeUnit', { unit: f.unit }) : '')
  const strokeName = (s: PartStroke) => t(s === 'unknown' ? 'sets.unknown' : `workout.tabs.${s}`)
  const strokeText = (r: SetRow) => {
    const s = strokesOf(r)
    if (s.length === 1) return strokeName(s[0]!)
    const names = s.map(strokeName).join(', ')
    return tab === 'all' ? t('sets.mixed', { strokes: names }) : t('sets.partOfMixed', { stroke: strokeName(tab), strokes: names })
  }
  const index = shown.findIndex((r) => r.n === open)
  const chosen = index >= 0 ? shown[index]! : null
  const chosenSwim = chosen ? onTab(chosen, tab) : null
  const chosenValue = chosenSwim ? swimMeasure(chosenSwim, measure, f.units) : null
  const measureName = t(`progress.measure.${measure}`)
  const go = (n: number | null) => onChange({ set: n })

  return (
    <>
      <section className="card sets-card" aria-labelledby="sets-chart-title">
        <div className="card-head">
          <h2 className="card-title" id="sets-chart-title">
            {tab === 'all' ? t('sets.title') : t('sets.titleStroke', { stroke: t(`workout.tabs.${tab}`) })}
          </h2>
          <div className="choice" role="group" aria-label={t('sets.axis')}>
            <span className="muted">{t('sets.axis')}</span>
            <div className="chips">
              {AXES.map((a) => (
                <button key={a} type="button" aria-pressed={a === axis} onClick={() => onChange({ x: a })}>
                  {t(`sets.axes.${a}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="chips measures" role="group" aria-label={t('sets.measure')}>
          {MEASURES.map((m) => (
            <button key={m} type="button" aria-pressed={m === measure} onClick={() => onChange({ m })}>
              {t(`sets.measures.${m}`)}
            </button>
          ))}
        </div>
        <SetChart
          rows={rows}
          parts={parts}
          measure={measure}
          axis={axis}
          line={line}
          open={chosen?.n ?? null}
          onOpen={(n) => go(n === chosen?.n ? null : n)}
          format={format}
          label={t('sets.chartLabel', {
            measure: measureName,
            sets: t('workout.sets', { count: shown.length }),
            average: line === null ? '–' : `${format(line)} ${unitOf(measure)}`.trim(),
          })}
        />
        <p className="legend muted small">
          {(tab === 'all' ? (['free', 'back', 'breast', 'fly'] as const) : [tab]).map((s) => (
            <span key={s}>
              <span className={`swatch stroke-${s}`} aria-hidden /> {t(`workout.tabs.${s}`)}
            </span>
          ))}
          <span>
            <span className="dash" aria-hidden /> {tab === 'all' ? t('sets.average') : t('sets.averageStroke', { stroke: t(`workout.tabs.${tab}`) })}
            {line !== null && <> {format(line)}</>}
          </span>
          <span>{t(LOWER_IS_BETTER[measure] ? 'progress.lower' : 'progress.higher')}</span>
        </p>
        <div className="point-pick">
          <button
            type="button"
            className="icon-button"
            aria-label={t('sets.earlier')}
            title={t('sets.earlier')}
            disabled={index === 0}
            onClick={() => go(shown[index < 0 ? shown.length - 1 : index - 1]?.n ?? null)}
          >
            <ChevronLeft size={20} />
          </button>
          <span className="point" aria-live="polite" dir={i18n.dir()}>
            {chosen ? (
              <>
                {t('sets.setN', { n: chosen.n })} · {strokeText(chosen)} ·{' '}
                <strong>
                  <bdi>{chosenValue === null ? '–' : format(chosenValue)}</bdi>
                </strong>{' '}
                {unitOf(measure)}
              </>
            ) : (
              <span className="muted">{t('sets.pickHint')}</span>
            )}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label={t('sets.later')}
            title={t('sets.later')}
            disabled={index === shown.length - 1}
            onClick={() => go(shown[index + 1]?.n ?? null)}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </section>

      <section className="card set-list" aria-labelledby="set-list-title">
        <h2 className="card-title" id="set-list-title">
          {tab === 'all' ? t('workout.sets', { count: shown.length }) : t('sets.withStroke', { count: shown.length, stroke: t(`workout.tabs.${tab}`) })}
        </h2>
        <div className="set-row set-head" aria-hidden>
          <span>#</span>
          <span>{t('sets.col.stroke')}</span>
          <span>{t('sets.col.lengths')}</span>
          <span>{t('sets.col.distance')}</span>
          <span>{t('sets.col.time')}</span>
          <span>{t(`sets.measures.${measure}`)}</span>
          <span>{t('sets.col.rest')}</span>
        </div>
        <ul>
          {shown.map((r) => {
            const s = onTab(r, tab)!
            const v = swimMeasure(s, measure, f.units)
            const isOpen = r.n === chosen?.n
            return (
              <li key={r.n} className={isOpen ? 'open' : undefined}>
                <button type="button" className="set-row" aria-expanded={isOpen} onClick={() => go(isOpen ? null : r.n)}>
                  <span className="n">
                    <span className="sr-only">{t('sets.setN', { n: '' })}</span>
                    {r.n}
                  </span>
                  <span className="stroke">
                    <Swatches strokes={tab === 'all' ? strokesOf(r) : [tab]} />
                    {strokeText(r)}
                  </span>
                  <span>
                    <span className="k">{t('sets.col.lengths')} </span>
                    {f.num(s.lengths)}
                  </span>
                  <span>
                    <span className="k">{t('sets.col.distance')} </span>
                    {f.distance(s.distanceM)}
                  </span>
                  <span>
                    <span className="k">{t('sets.col.time')} </span>
                    <bdi>{duration(s.durationS)}</bdi>
                  </span>
                  <span>
                    <span className="k">{t(`sets.measures.${measure}`)} </span>
                    <bdi>{v === null ? '–' : format(v)}</bdi>
                  </span>
                  <span>
                    <span className="k">{t('sets.col.rest')} </span>
                    <bdi>{r.restAfterS === null ? '–' : duration(r.restAfterS)}</bdi>
                  </span>
                </button>
                {isOpen && (
                  <table className="lengths">
                    <caption className="sr-only">{t('sets.lengthsOf', { n: r.n })}</caption>
                    <thead>
                      <tr>
                        <th scope="col">{t('sets.col.length')}</th>
                        <th scope="col">{t('sets.col.stroke')}</th>
                        <th scope="col">{t('sets.col.time')}</th>
                        <th scope="col">{t('sets.col.strokes')}</th>
                        <th scope="col">SWOLF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.lengthsList.map((l, i) => (
                        <tr key={l.n}>
                          <td>{i + 1}</td>
                          <td>
                            <span className={`swatch stroke-${l.stroke}`} aria-hidden /> {strokeName(l.stroke)}
                          </td>
                          <td>
                            <bdi>{minSec(l.durationS)}</bdi>
                          </td>
                          <td>{f.num(l.strokes)}</td>
                          <td>{f.num(l.durationS + l.strokes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}
