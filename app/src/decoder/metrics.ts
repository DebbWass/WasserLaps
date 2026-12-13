// Metrics the watch does not store but that follow from what it does (PROJECT_SPEC.md,
// "Metrics: definitions"). One module for the screens and the CSV export (docs/DESIGN.md §3).
// Values are stored in metres, as the watch does; yards are computed on display (REQ-010).
import type { WatchEvent } from './decoder'

export type Units = 'm' | 'yd'
export const METRES_PER_YARD = 0.9144

/** Converts metres to the chosen unit. */
export function distanceIn(metres: number, units: Units): number {
  return units === 'm' ? metres : metres / METRES_PER_YARD
}

/** Seconds per 100 m or per 100 yd; null when there is no distance. */
export function pacePer100(seconds: number, metres: number, units: Units = 'm'): number | null {
  const d = distanceIn(metres, units)
  return d > 0 ? (seconds / d) * 100 : null
}

export interface EventMetrics {
  /** Seconds + strokes for one (average) length. */
  swolf: number
  /** Distance per stroke in metres; null when no strokes were counted. */
  mPerStroke: number | null
  strokesPerMin: number | null
}

/** For a length, or a set as its average length (a set's `strokes` is already per length). */
export function eventMetrics(e: WatchEvent): EventMetrics {
  const perLenS = e.durationS / e.lengths
  const perLenM = e.distanceM / e.lengths
  const k = e.strokes
  return {
    swolf: perLenS + k,
    mPerStroke: k ? perLenM / k : null,
    strokesPerMin: perLenS ? (60 * k) / perLenS : null,
  }
}
