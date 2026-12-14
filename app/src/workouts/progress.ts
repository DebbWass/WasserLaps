// Progress over time (SC-08; CR-003, ADR-020), worked out from the saved workout summaries
// only. Each chart has one point per workout; values are in the chosen units.
import { distanceIn, type Units } from '../decoder/metrics'
import { MIN_EARLIER, pace, samePool, swum, tabStats, USUAL_BAND, type Saved, type Tab } from './stats'

export type Period = '3m' | '1y' | 'all'
export const PERIODS: Period[] = ['3m', '1y', 'all']
export type Measure = 'pace' | 'swolf' | 'perStroke' | 'strokes'
export const MEASURES: Measure[] = ['pace', 'swolf', 'perStroke', 'strokes']
export type Bucketing = 'month' | 'week'

/** A workout joins a stroke's charts only with at least this much of that stroke (ADR-020). */
export const MIN_STROKE_M = 100

/** Pace, SWOLF and strokes per length are better when lower; distance per stroke when higher. */
export const LOWER_IS_BETTER: Record<Measure, boolean> = { pace: true, swolf: true, perStroke: false, strokes: true }

const pad = (n: number) => String(n).padStart(2, '0')

/** Local wall-clock time as the saved workouts store it: "2019-09-09T06:55:52". */
export function localIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** Start of the period, counted back from now; null for everything. */
export function periodStart(period: Period, now: Date): string | null {
  if (period === 'all') return null
  const d = new Date(now)
  d.setMonth(d.getMonth() - (period === '3m' ? 3 : 12))
  return localIso(d)
}

/** The period's workouts, oldest first. */
export function inPeriod(workouts: readonly Saved[], period: Period, now: Date): Saved[] {
  const from = periodStart(period, now)
  return workouts.filter((w) => from === null || w.start >= from).sort((a, b) => a.startEpoch - b.startEpoch)
}

export interface Pool {
  poolM: number
  distanceM: number
}

/** The pool lengths swum, the one with the most distance first. */
export function pools(workouts: readonly Saved[]): Pool[] {
  const out: Pool[] = []
  for (const w of workouts) {
    const p = out.find((o) => samePool(o.poolM, w.poolM))
    if (p) p.distanceM += w.distanceM
    else out.push({ poolM: w.poolM, distanceM: w.distanceM })
  }
  return out.sort((a, b) => b.distanceM - a.distanceM || a.poolM - b.poolM)
}

/** Whether a workout belongs on the measure charts for this stroke and pool. */
export function onCharts(w: Saved, tab: Tab, poolM: number): boolean {
  if (!samePool(w.poolM, poolM)) return false
  return tab === 'all' ? swum(w, tab) : (w.byStroke[tab]?.distanceM ?? 0) >= MIN_STROKE_M
}

export interface Point {
  key: string
  start: string
  value: number
}

/** The value of one measure for a workout and stroke, in the chosen units; null if it cannot be worked out. */
export function measureOf(w: Saved, measure: Measure, tab: Tab, units: Units): number | null {
  const st = tabStats(w, tab)
  switch (measure) {
    case 'pace':
      return pace(st, units)
    case 'swolf':
      return st.swolf
    case 'perStroke':
      return st.mPerStroke === null ? null : distanceIn(st.mPerStroke, units)
    case 'strokes':
      return st.strokesPerLength > 0 ? st.strokesPerLength : null
  }
}

/** One point per workout, oldest first, from the period's workouts. */
export function series(workouts: readonly Saved[], measure: Measure, tab: Tab, poolM: number, units: Units): Point[] {
  const out: Point[] = []
  for (const w of [...workouts].sort((a, b) => a.startEpoch - b.startEpoch)) {
    if (!onCharts(w, tab, poolM)) continue
    const value = measureOf(w, measure, tab, units)
    if (value !== null) out.push({ key: w.key, start: w.start, value })
  }
  return out
}

export type Verdict = { kind: 'tooFew'; have: number } | { kind: 'better' | 'usual' | 'worse'; average: number }

export const average = (points: readonly Point[]) => points.reduce((a, p) => a + p.value, 0) / points.length

/**
 * The latest workout against the average of every workout on the chart, with the ADR-019
 * band; null for an empty chart.
 */
export function verdict(points: readonly Point[], measure: Measure): Verdict | null {
  if (!points.length) return null
  const earlier = points.length - 1
  if (earlier < MIN_EARLIER) return { kind: 'tooFew', have: earlier }
  const avg = average(points)
  const diff = (points[points.length - 1]!.value - avg) / avg
  const lowerSide = diff < -USUAL_BAND
  const higherSide = diff > USUAL_BAND
  if (!lowerSide && !higherSide) return { kind: 'usual', average: avg }
  return { kind: lowerSide === LOWER_IS_BETTER[measure] ? 'better' : 'worse', average: avg }
}

// ---------------------------------------------------------------- volume

export interface Bucket {
  /** "2019-09" for a month, the first day "2019-09-08" for a week. */
  key: string
  distanceM: number
  count: number
}

const dayNumber = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000
const dayIso = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10)

/** First day of the week holding this date; weeks start on Sunday (0) or Monday (1). */
export function weekOf(iso: string, weekStartsOn: 0 | 1): string {
  const n = dayNumber(iso)
  const weekday = new Date(n * 86_400_000).getUTCDay()
  return dayIso(n - ((weekday - weekStartsOn + 7) % 7))
}

function keyOf(iso: string, by: Bucketing, weekStartsOn: 0 | 1) {
  return by === 'month' ? iso.slice(0, 7) : weekOf(iso, weekStartsOn)
}

function nextKey(key: string, by: Bucketing) {
  if (by === 'week') return dayIso(dayNumber(key) + 7)
  const y = +key.slice(0, 4)
  const m = +key.slice(5, 7)
  return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`
}

/**
 * Distance and number of workouts per month or week, every pool and stroke, empty buckets
 * included. Runs from the period's start (or the first workout, for everything) to now
 * (or the latest workout, for everything).
 */
export function volume(
  workouts: readonly Saved[],
  period: Period,
  by: Bucketing,
  now: Date,
  weekStartsOn: 0 | 1,
): Bucket[] {
  const list = inPeriod(workouts, period, now)
  if (!list.length) return []
  const from = periodStart(period, now) ?? list[0]!.start
  const to = period === 'all' ? list[list.length - 1]!.start : localIso(now)
  const last = keyOf(to, by, weekStartsOn)
  const buckets: Bucket[] = []
  for (let key = keyOf(from, by, weekStartsOn); key <= last; key = nextKey(key, by)) {
    buckets.push({ key, distanceM: 0, count: 0 })
  }
  for (const w of list) {
    const b = buckets.find((o) => o.key === keyOf(w.start, by, weekStartsOn))
    if (b) {
      b.distanceM += w.distanceM
      b.count += 1
    }
  }
  return buckets
}
