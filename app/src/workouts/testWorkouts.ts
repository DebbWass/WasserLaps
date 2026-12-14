// Workouts for the tests: a made-up one, and the owner's real ones where the watch folders
// exist on this computer (as in the golden test).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { decodeWatch } from '../decoder/decoder'
import { workoutDocs, type DetailDoc, type WorkoutDoc } from '../import/workoutDocs'
import type { Saved } from './stats'

export const NONE = { distanceM: 0, swimS: 0, avgStrokesPerLength: 0, calories: 0 }

/** A 20 m workout of freestyle and backstroke; SWOLF = 20 s + 8 strokes = 28 unless changed. */
export function make(startEpoch: number, over: Partial<WorkoutDoc> = {}): Saved {
  const d = new Date(startEpoch * 1000)
  const start = d.toISOString().slice(0, 19)
  const w: WorkoutDoc = {
    deviceId: 'abcdef0011223344',
    watchWorkoutId: String(startEpoch),
    startEpoch,
    start,
    distanceM: 400,
    poolM: 20,
    lengths: 20,
    sets: 2,
    totalS: 600,
    restS: 200,
    swimS: 400,
    calories: 100,
    avgStrokesPerLength: 8,
    byStroke: {
      free: { distanceM: 300, swimS: 285, avgStrokesPerLength: 7, calories: 70 },
      back: { distanceM: 100, swimS: 115, avgStrokesPerLength: 11, calories: 30 },
      breast: NONE,
      fly: NONE,
    },
    watchStrokeRateAvgS: 0,
    setsRebuilt: false,
    warnings: [],
    decoderVersion: 1,
    importedAt: 0,
    debugCopy: false,
    ...over,
  }
  return { ...w, key: `${w.deviceId}_${startEpoch}` }
}

const repo = resolve(__dirname, '../../..')
const watchDir = process.env.SWIMWATCH_WATCH_DIR ?? join(repo, 'watchFiles')
export const watches = ['watch1', 'watch2'].filter((w) => existsSync(join(watchDir, w, 'WORKOUTS')))

/** The owner's real workouts as saved: summary and detail (sets and lengths). */
export function realWorkoutsWithDetail(): { summary: Saved; detail: DetailDoc }[] {
  return watches.flatMap((w) => {
    const dir = join(watchDir, w)
    const files = readdirSync(join(dir, 'WORKOUTS')).map((n) => ({ path: `${dir}/WORKOUTS/${n}`, bytes: new Uint8Array(readFileSync(join(dir, 'WORKOUTS', n))) }))
    return decodeWatch(files).workouts.map((x) => {
      const { summary: s, detail } = workoutDocs(x, 0, false)
      return { summary: { ...s, key: `${s.deviceId}_${s.startEpoch}` }, detail }
    })
  })
}

export const realWorkouts = (): Saved[] => realWorkoutsWithDetail().map((x) => x.summary)
