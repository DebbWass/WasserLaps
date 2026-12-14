// What the workout list and workout screen show (SC-03, SC-05; REQ-004..007, ADR-019),
// worked out from the saved workout summaries only. Formulas: PROJECT_SPEC.md,
// "Metrics: definitions". Values stay in metres; yards are computed on display (REQ-010).
import { pacePer100, type Units } from '../decoder/metrics'
import type { StrokeKey, WorkoutDoc } from '../import/workoutDocs'

export type Saved = WorkoutDoc & { key: string }
export type Tab = 'all' | StrokeKey
export const STROKES: StrokeKey[] = ['free', 'back', 'breast', 'fly']

export interface TabStats {
  distanceM: number
  lengths: number
  swimS: number
  /** Total time and rest exist for the whole workout only: the watch does not split rest by stroke. */
  totalS: number | null
  restS: number | null
  strokesPerLength: number
  /** Metres per stroke; null when no strokes were counted. */
  mPerStroke: number | null
  /** Seconds + strokes for an average length; null without lengths. */
  swolf: number | null
  calories: number
  /** This stroke's share of the workout's distance, 0..1; null on the All tab. */
  share: number | null
}

export function swum(w: WorkoutDoc, tab: Tab): boolean {
  return tab === 'all' || (w.byStroke[tab]?.distanceM ?? 0) > 0
}

export function tabStats(w: WorkoutDoc, tab: Tab): TabStats {
  if (tab === 'all') {
    return finish(w.distanceM, w.lengths, w.swimS, w.avgStrokesPerLength, w.calories, {
      totalS: w.totalS,
      restS: w.restS,
      share: null,
    })
  }
  const s = w.byStroke[tab] ?? { distanceM: 0, swimS: 0, avgStrokesPerLength: 0, calories: 0 }
  const lengths = w.poolM > 0 ? Math.round(s.distanceM / w.poolM) : 0
  return finish(s.distanceM, lengths, s.swimS, s.avgStrokesPerLength, s.calories, {
    totalS: null,
    restS: null,
    share: w.distanceM > 0 ? s.distanceM / w.distanceM : 0,
  })
}

function finish(
  distanceM: number,
  lengths: number,
  swimS: number,
  spl: number,
  calories: number,
  rest: Pick<TabStats, 'totalS' | 'restS' | 'share'>,
): TabStats {
  const perLengthM = lengths ? distanceM / lengths : 0
  return {
    distanceM,
    lengths,
    swimS,
    strokesPerLength: spl,
    mPerStroke: spl > 0 && lengths ? perLengthM / spl : null,
    swolf: lengths ? swimS / lengths + spl : null,
    calories,
    ...rest,
  }
}

/** Seconds per 100 m or 100 yd of swim time (rest left out). */
export function pace(st: TabStats, units: Units): number | null {
  return pacePer100(st.swimS, st.distanceM, units)
}


// ---------------------------------------------------------------- SWOLF against the usual

/** Earlier workouts needed before a SWOLF is compared (ADR-019). */
export const MIN_EARLIER = 3
/** Within this share of the average counts as "as usual" (ADR-019). */
export const USUAL_BAND = 0.03

export type SwolfVerdict =
  | { kind: 'tooFew'; have: number }
  | { kind: 'better' | 'usual' | 'worse'; average: number }

/** Pool lengths within 5 cm are the same pool. */
export const samePool = (a: number, b: number) => Math.abs(a - b) < 0.05

/**
 * Compares a workout's SWOLF with the owner's own average, never with general tables: the
 * average of the earlier workouts in the same pool length, for the same stroke (ADR-019).
 * Lower SWOLF is better.
 */
export function swolfVerdict(w: Saved, all: readonly Saved[], tab: Tab): SwolfVerdict | null {
  const mine = tabStats(w, tab).swolf
  if (mine === null) return null
  const earlier = all
    .filter((o) => o.startEpoch < w.startEpoch && samePool(o.poolM, w.poolM) && swum(o, tab))
    .map((o) => tabStats(o, tab).swolf)
    .filter((v): v is number => v !== null)
  if (earlier.length < MIN_EARLIER) return { kind: 'tooFew', have: earlier.length }
  const average = earlier.reduce((a, b) => a + b, 0) / earlier.length
  const diff = (mine - average) / average
  return { kind: diff < -USUAL_BAND ? 'better' : diff > USUAL_BAND ? 'worse' : 'usual', average }
}

// ---------------------------------------------------------------- the list

export interface Month {
  /** "2019-09" */
  key: string
  workouts: Saved[]
  distanceM: number
}

/** Newest first, grouped by the month of the watch's local start time (REQ-004). */
export function byMonth(workouts: readonly Saved[]): Month[] {
  const sorted = [...workouts].sort((a, b) => b.startEpoch - a.startEpoch)
  const months: Month[] = []
  for (const w of sorted) {
    const key = w.start.slice(0, 7)
    let m = months[months.length - 1]
    if (!m || m.key !== key) months.push((m = { key, workouts: [], distanceM: 0 }))
    m.workouts.push(w)
    m.distanceM += w.distanceM
  }
  return months
}

/** Older and newer neighbours of a workout, by start time (REQ-005). */
export function neighbours(key: string, workouts: readonly Saved[]): { older?: Saved; newer?: Saved } {
  const sorted = [...workouts].sort((a, b) => a.startEpoch - b.startEpoch)
  const i = sorted.findIndex((w) => w.key === key)
  if (i < 0) return {}
  return { older: sorted[i - 1], newer: sorted[i + 1] }
}

// ---------------------------------------------------------------- formats

/** 36:21 or 1:45:30. */
export function duration(s: number): string {
  const t = Math.round(s)
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const sec = t % 60
  const mm = h ? String(m).padStart(2, '0') : String(m)
  return `${h ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`
}

/** Pace as 1:51. */
export function minSec(s: number): string {
  const t = Math.round(s)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

/** Last 4 characters of a watch id, as Settings shows it. */
export const shortId = (deviceId: string) => deviceId.slice(-4)
