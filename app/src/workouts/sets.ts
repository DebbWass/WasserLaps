// The sets of one workout for its chart and set list (SC-05; REQ-008, REQ-009, ADR-021),
// from the workout's detail document (sets and lengths). Values stay in metres and seconds;
// the chosen units apply when a measure is worked out.
import { distanceIn, pacePer100, type Units } from '../decoder/metrics'
import type { DetailDoc, SetStroke, StrokeKey } from '../import/workoutDocs'
import type { Measure } from './progress'
import type { Tab } from './stats'

export type Axis = 'distance' | 'time'
export const AXES: Axis[] = ['distance', 'time']
export type PartStroke = StrokeKey | 'unknown'
export type SetLength = DetailDoc['lengths'][number]

/** Enough to work out every measure: a set, a stroke's part of it, or a length. */
export interface Swim {
  durationS: number
  distanceM: number
  lengths: number
  /** All strokes counted, not per length. */
  strokes: number
}

/** A bar of the chart: a whole set, or one stroke of a mixed set in the order swum (AC-004). */
export interface Part extends Swim {
  set: number
  stroke: PartStroke
  /** Seconds from the workout's start. */
  startS: number
  /** Metres swum in the workout before this part. */
  fromM: number
}

export interface SetRow extends Swim {
  n: number
  stroke: SetStroke
  startS: number
  parts: Part[]
  lengthsList: SetLength[]
  /** Rest before the next set; null for the last set. */
  restAfterS: number | null
}

/** The sets in order, each split into its strokes when the watch marked it mixed. */
export function setRows(detail: DetailDoc): SetRow[] {
  const sets = [...detail.sets].sort((a, b) => a.startS - b.startS)
  let fromM = 0
  return sets.map((s, i) => {
    const lengthsList = detail.lengths.filter((l) => l.set === s.n).sort((a, b) => a.startS - b.startS)
    const parts: Part[] = []
    if (s.stroke === 'mixed' && lengthsList.length) {
      for (const l of lengthsList) {
        const last = parts[parts.length - 1]
        if (last && last.stroke === l.stroke) {
          last.durationS += l.durationS
          last.distanceM += l.distanceM
          last.lengths += 1
          last.strokes += l.strokes
        } else {
          parts.push({ set: s.n, stroke: l.stroke, startS: l.startS, fromM: 0, durationS: l.durationS, distanceM: l.distanceM, lengths: 1, strokes: l.strokes })
        }
      }
    } else {
      const stroke: PartStroke = s.stroke === 'mixed' ? 'unknown' : s.stroke
      parts.push({ set: s.n, stroke, startS: s.startS, fromM: 0, durationS: s.durationS, distanceM: s.distanceM, lengths: s.lengths, strokes: s.strokesPerLength * s.lengths })
    }
    for (const p of parts) {
      p.fromM = fromM
      fromM += p.distanceM
    }
    const next = sets[i + 1]
    return {
      n: s.n,
      stroke: s.stroke,
      startS: s.startS,
      durationS: s.durationS,
      distanceM: s.distanceM,
      lengths: s.lengths,
      strokes: s.strokesPerLength * s.lengths,
      parts,
      lengthsList,
      restAfterS: next ? Math.max(0, next.startS - s.startS - s.durationS) : null,
    }
  })
}

/** The strokes of a set in the order swum, each once per change (a medley: fly, back, breast, free). */
export const strokesOf = (row: SetRow): PartStroke[] => row.parts.map((p) => p.stroke)

/** What a set shows on a tab: the whole set on All, that stroke's part (summed) on a stroke tab, or null. */
export function onTab(row: SetRow, tab: Tab): Swim | null {
  if (tab === 'all') return row
  const mine = row.parts.filter((p) => p.stroke === tab)
  if (!mine.length) return null
  if (mine.length === 1 && row.parts.length === 1) return row
  return {
    durationS: mine.reduce((a, p) => a + p.durationS, 0),
    distanceM: mine.reduce((a, p) => a + p.distanceM, 0),
    lengths: mine.reduce((a, p) => a + p.lengths, 0),
    strokes: mine.reduce((a, p) => a + p.strokes, 0),
  }
}

/** The bars for a tab: every part on All, that stroke's parts on a stroke tab (in their place). */
export const partsOn = (rows: readonly SetRow[], tab: Tab): Part[] => rows.flatMap((r) => r.parts).filter((p) => tab === 'all' || p.stroke === tab)

/** A measure of a set, part or length in the chosen units; null if it cannot be worked out. */
export function swimMeasure(s: Swim, measure: Measure, units: Units): number | null {
  switch (measure) {
    case 'pace':
      return pacePer100(s.durationS, s.distanceM, units)
    case 'swolf':
      return s.lengths ? (s.durationS + s.strokes) / s.lengths : null
    case 'perStroke':
      return s.strokes > 0 ? distanceIn(s.distanceM, units) / s.strokes : null
    case 'strokes':
      return s.lengths ? s.strokes / s.lengths : null
  }
}

/** The dashed line is the workout's (or the stroke's) own value, as in the stats above the chart: `measureOf` in progress.ts. */

/** Round axis ticks from 0 up to the first one at or past max: about `count` steps chosen from `steps`. */
export function ticks(max: number, steps: readonly number[], count = 4): number[] {
  if (!(max > 0)) return [0]
  const step = steps.find((s) => max / s <= count) ?? steps[steps.length - 1]!
  const out = [0]
  while (out[out.length - 1]! < max - 1e-9) out.push(Math.round(out.length * step * 1000) / 1000)
  return out
}

export const NUMBER_STEPS = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000]
/** Seconds: for pace on the y axis and time on the x axis. */
export const TIME_STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600]
