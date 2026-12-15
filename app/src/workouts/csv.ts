// CSV export of all workouts, sets and lengths (REQ-015, ADR-022), and the weight tracking
// (ADR-027, a fourth file when there is any): UTF-8 with
// a byte-order mark so Excel reads Hebrew, headers in the app's language with the unit,
// values in the chosen units, times in seconds as plain numbers. Pace, SWOLF and distance
// per stroke come from the same code as the screens.
import { distanceIn, type Units } from '../decoder/metrics'
import { localIso } from './progress'
import type { WeightPoint } from '../profile/watch'
import type { DetailDoc } from '../import/workoutDocs'
import { measureOf } from './progress'
import { setRows, swimMeasure, type PartStroke } from './sets'
import { tabStats, type Saved } from './stats'

export type Translate = (key: string, options?: Record<string, unknown>) => string

export interface CsvFile {
  name: string
  text: string
}

const BOM = '\uFEFF'

/** A number as Excel reads it: a dot, no thousands separator; empty when unknown. */
const num = (v: number | null | undefined, digits: number) => (v === null || v === undefined || !Number.isFinite(v) ? '' : String(Number(v.toFixed(digits))))

function cell(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

function table(rows: string[][]): string {
  return BOM + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export function csvFiles(
  workouts: readonly Saved[],
  details: ReadonlyMap<string, DetailDoc>,
  units: Units,
  t: Translate,
  watchName: (deviceId: string) => string,
  weights: readonly WeightPoint[] = [],
): CsvFile[] {
  const u = t(`units.${units}`)
  const h = (key: string) => t(`csv.${key}`, { unit: u })
  const d = (m: number) => num(distanceIn(m, units), units === 'm' ? 2 : 1)
  const strokeName = (s: PartStroke | 'mixed') => t(s === 'mixed' ? 'csv.mixed' : s === 'unknown' ? 'sets.unknown' : `workout.tabs.${s}`)
  const sorted = [...workouts].sort((a, b) => a.startEpoch - b.startEpoch)
  const when = (w: Saved) => [w.start.slice(0, 10), w.start.slice(11, 16)]

  const ws: string[][] = [
    ['date', 'time', 'watch', 'distance', 'lengths', 'sets', 'pool', 'totalS', 'restS', 'swimS', 'pace', 'spl', 'dps', 'swolf', 'calories'].map(h),
  ]
  const ss: string[][] = [['date', 'time', 'set', 'stroke', 'lengths', 'distance', 'timeS', 'restAfterS', 'pace', 'spl', 'dps', 'swolf'].map(h)]
  const ls: string[][] = [['date', 'time', 'set', 'length', 'stroke', 'timeS', 'strokes', 'swolf'].map(h)]

  for (const w of sorted) {
    const st = tabStats(w, 'all')
    ws.push([
      ...when(w),
      watchName(w.deviceId),
      d(w.distanceM),
      String(w.lengths),
      String(w.sets),
      d(w.poolM),
      num(w.totalS, 1),
      num(w.restS, 1),
      num(w.swimS, 1),
      num(measureOf(w, 'pace', 'all', units), 1),
      num(st.strokesPerLength, 2),
      num(measureOf(w, 'perStroke', 'all', units), 2),
      num(st.swolf, 1),
      String(w.calories),
    ])
    const detail = details.get(w.key)
    if (!detail) continue
    for (const r of setRows(detail)) {
      ss.push([
        ...when(w),
        String(r.n),
        strokeName(r.stroke),
        String(r.lengths),
        d(r.distanceM),
        num(r.durationS, 1),
        num(r.restAfterS, 1),
        num(swimMeasure(r, 'pace', units), 1),
        num(swimMeasure(r, 'strokes', units), 2),
        num(swimMeasure(r, 'perStroke', units), 2),
        num(swimMeasure(r, 'swolf', units), 1),
      ])
      r.lengthsList.forEach((l, i) => {
        ls.push([...when(w), String(r.n), String(i + 1), strokeName(l.stroke), num(l.durationS, 1), String(l.strokes), num(l.durationS + l.strokes, 1)])
      })
    }
  }
  const files = [
    { name: 'workouts.csv', text: table(ws) },
    { name: 'sets.csv', text: table(ss) },
    { name: 'lengths.csv', text: table(ls) },
  ]
  if (weights.length) {
    const wt: string[][] = [[h('date'), h('time'), h('watch'), h('weight'), h('weightUnit'), h('weightKg'), h('age'), h('sex')]]
    for (const p of [...weights].sort((a, b) => a.at - b.at)) {
      const at = localIso(new Date(p.at))
      wt.push([at.slice(0, 10), at.slice(11, 16), watchName(p.deviceId), String(p.weight), p.weightUnit, num(p.weightKg, 1), String(p.age), t(`profile.watch.${p.sex}`)])
    }
    files.push({ name: 'weights.csv', text: table(wt) })
  }
  return files
}
