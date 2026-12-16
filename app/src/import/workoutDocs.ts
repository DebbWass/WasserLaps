// Turns a decoded workout into the Firestore documents of docs/DESIGN.md §3:
//   users/{uid}/workouts/{key}               summary, small, read by the list
//   users/{uid}/workouts/{key}/detail/data   sets and lengths, read when a workout opens
//   users/{uid}/workouts/{key}/debug/wrk     the .WRK file, kept 3 months (CR-002)
// Values stay in metres and seconds as the watch stores them; pace, SWOLF and distance per
// stroke are computed on display (src/decoder/metrics.ts).
import type { BleWorkout } from '../decoder/ble'
import { DECODER_VERSION, type Stroke, type WatchEvent, type Workout } from '../decoder/decoder'

export type StrokeKey = 'free' | 'back' | 'breast' | 'fly'
export type SetStroke = StrokeKey | 'mixed'

const STROKE_KEY: Record<Stroke, StrokeKey> = { freestyle: 'free', backstroke: 'back', breaststroke: 'breast', butterfly: 'fly' }
const CODE_KEY: Record<number, StrokeKey> = { 3: 'free', 4: 'breast', 5: 'back', 6: 'fly' }

/** Pool lengths that are common in metres; anything else may mean the watch was set to yards. */
const COMMON_POOLS_M = [20, 25, 100 / 3, 50]

export function unusualPool(poolM: number): boolean {
  return !COMMON_POOLS_M.some((p) => Math.abs(p - poolM) < 0.05)
}

export interface WorkoutDoc {
  deviceId: string
  watchWorkoutId: string
  startEpoch: number
  /** Local wall-clock time as on the watch, ISO without zone. */
  start: string
  distanceM: number
  poolM: number
  lengths: number
  sets: number
  totalS: number
  restS: number
  /** Swim (active) time = total - rest (spec, "Metrics: definitions"). */
  swimS: number
  calories: number
  avgStrokesPerLength: number
  byStroke: Record<StrokeKey, { distanceM: number; swimS: number; avgStrokesPerLength: number; calories: number }>
  /** Stored, not shown (Q5). */
  watchStrokeRateAvgS: number
  setsRebuilt: boolean
  warnings: ('setsRebuilt' | 'unusualPool')[]
  decoderVersion: number
  /** Milliseconds since 1970; the 3-month debug-copy clock starts here (CR-002). */
  importedAt: number
  debugCopy: boolean
  /** Read over Bluetooth: a summary with no sets, lengths or debug copy (ADR-029). A USB
   *  import of the same workout replaces it with the full one. */
  summaryOnly?: true
  /** The Bluetooth System ID of the watch it was read from (ADR-029). */
  bleId?: string
}

export interface DetailDoc {
  sets: { n: number; startS: number; durationS: number; distanceM: number; lengths: number; strokesPerLength: number; stroke: SetStroke }[]
  lengths: { n: number; set: number; startS: number; durationS: number; distanceM: number; strokes: number; stroke: StrokeKey | 'unknown'; watchStrokeRateS: number }[]
}

const byStart = (a: WatchEvent, b: WatchEvent) => a.startS - b.startS

export function workoutDocs(w: Workout, importedAt: number, debugCopy: boolean): { summary: WorkoutDoc; detail: DetailDoc } {
  const s = w.summary
  const sets = [...w.sets].sort(byStart)
  const lengths = [...w.lengths].sort(byStart)
  const warnings: WorkoutDoc['warnings'] = []
  if (w.setsRebuilt) warnings.push('setsRebuilt')
  if (unusualPool(s.poolM)) warnings.push('unusualPool')

  // The lengths of set n are the next `lengths` lengths in time order (set checks passed,
  // or the sets were rebuilt from these very lengths).
  const setOf: number[] = []
  sets.forEach((set, i) => {
    for (let k = 0; k < set.lengths; k++) setOf.push(i + 1)
  })

  const byStroke = {} as WorkoutDoc['byStroke']
  for (const [name, v] of Object.entries(s.byStroke) as [Stroke, (typeof s.byStroke)[Stroke]][]) {
    byStroke[STROKE_KEY[name]] = { distanceM: v.distanceM, swimS: v.swimS, avgStrokesPerLength: v.avgStrokesPerLength, calories: v.calories }
  }

  return {
    summary: {
      deviceId: w.deviceId,
      watchWorkoutId: w.id,
      startEpoch: s.startEpoch,
      start: s.start,
      distanceM: s.distanceM,
      poolM: s.poolM,
      lengths: lengths.length,
      sets: sets.length,
      totalS: s.totalS,
      restS: s.restS,
      swimS: s.totalS - s.restS,
      calories: s.calories,
      avgStrokesPerLength: s.avgStrokesPerLength,
      byStroke,
      watchStrokeRateAvgS: s.watchStrokeRateAvg,
      setsRebuilt: w.setsRebuilt,
      warnings,
      decoderVersion: DECODER_VERSION,
      importedAt,
      debugCopy,
    },
    detail: {
      sets: sets.map((e, i) => ({
        n: i + 1,
        startS: e.startS,
        durationS: e.durationS,
        distanceM: e.distanceM,
        lengths: e.lengths,
        strokesPerLength: e.strokes,
        stroke: CODE_KEY[e.strokeCode] ?? 'mixed',
      })),
      lengths: lengths.map((e, i) => ({
        n: i + 1,
        set: setOf[i] ?? 0,
        startS: e.startS,
        durationS: e.durationS,
        distanceM: e.distanceM,
        strokes: e.strokes,
        stroke: CODE_KEY[e.strokeCode] ?? 'unknown',
        watchStrokeRateS: e.watchStrokeRate ?? 0,
      })),
    },
  }
}

/** The document of a workout read over Bluetooth (ADR-029): the summary only. Strokes per
 *  length are whole numbers and times whole seconds, as the watch sends them. */
export function bleWorkoutDoc(b: BleWorkout, deviceId: string, bleId: string, importedAt: number): WorkoutDoc {
  const byStroke = {} as WorkoutDoc['byStroke']
  for (const [name, v] of Object.entries(b.byStroke) as [Stroke, BleWorkout['byStroke'][Stroke]][]) {
    byStroke[STROKE_KEY[name]] = { distanceM: v.distanceM, swimS: v.swimS, avgStrokesPerLength: v.avgStrokesPerLength, calories: 0 }
  }
  return {
    deviceId,
    watchWorkoutId: '',
    startEpoch: b.startEpoch,
    start: b.start,
    distanceM: b.distanceM,
    poolM: b.poolM,
    lengths: b.lengths,
    sets: b.sets,
    totalS: b.totalS,
    restS: b.restS,
    swimS: b.totalS - b.restS,
    calories: b.calories,
    avgStrokesPerLength: b.avgStrokesPerLength,
    byStroke,
    watchStrokeRateAvgS: 0,
    setsRebuilt: false,
    warnings: unusualPool(b.poolM) ? ['unusualPool'] : [],
    decoderVersion: DECODER_VERSION,
    importedAt,
    debugCopy: false,
    summaryOnly: true,
    bleId,
  }
}
