// INC-4: what the workout list and workout screen show (REQ-004..007, AC-002, AC-003) and
// the SWOLF comparison with the owner's own average (ADR-019). The owner's real workouts
// are used only where the watch folders exist on this computer (as in the golden test).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeWatch } from '../decoder/decoder'
import { workoutDocs, type WorkoutDoc } from '../import/workoutDocs'
import { byMonth, duration, minSec, neighbours, pace, STROKES, swolfVerdict, swum, tabStats, type Saved } from './stats'

const NONE = { distanceM: 0, swimS: 0, avgStrokesPerLength: 0, calories: 0 }

/** A 20 m workout of freestyle and backstroke; SWOLF = 20 s + 8 strokes = 28 unless changed. */
function make(startEpoch: number, over: Partial<WorkoutDoc> = {}): Saved {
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

describe('stats per tab (REQ-006, REQ-007)', () => {
  it('All: the ten stats', () => {
    const s = tabStats(make(1), 'all')
    expect(s).toMatchObject({ distanceM: 400, lengths: 20, swimS: 400, totalS: 600, restS: 200, strokesPerLength: 8, calories: 100, share: null })
    expect(s.swolf).toBeCloseTo(28)
    expect(s.mPerStroke).toBeCloseTo(2.5)
    expect(pace(s, 'm')).toBeCloseTo(100)
    expect(pace(s, 'yd')).toBeCloseTo(100 * 0.9144)
  })

  it('a stroke: its own lengths and share, no total time or rest', () => {
    const s = tabStats(make(1), 'free')
    expect(s).toMatchObject({ distanceM: 300, lengths: 15, swimS: 285, totalS: null, restS: null, strokesPerLength: 7, calories: 70 })
    expect(s.share).toBeCloseTo(0.75)
    expect(s.swolf).toBeCloseTo(19 + 7)
    expect(s.mPerStroke).toBeCloseTo(20 / 7)
  })

  it('a stroke not swum is not a tab to open', () => {
    const w = make(1)
    expect(STROKES.filter((k) => swum(w, k))).toEqual(['free', 'back'])
    expect(swum(w, 'all')).toBe(true)
    expect(tabStats(w, 'fly')).toMatchObject({ lengths: 0, swolf: null, mPerStroke: null })
  })
})

describe('SWOLF against the owner\'s own average (ADR-019)', () => {
  const day = 86_400
  const swolfOf = (spl: number) => ({ avgStrokesPerLength: spl }) // 20 s per length + spl

  it('needs 3 earlier workouts in the same pool length', () => {
    const earlier = [make(day), make(2 * day), make(3 * day, { poolM: 25 })]
    const w = make(10 * day)
    expect(swolfVerdict(w, [...earlier, w], 'all')).toEqual({ kind: 'tooFew', have: 2 })
  })

  it('later workouts do not count; a workout never compares with itself', () => {
    const w = make(day)
    const later = [make(2 * day), make(3 * day), make(4 * day)]
    expect(swolfVerdict(w, [w, ...later], 'all')).toEqual({ kind: 'tooFew', have: 0 })
  })

  it('better, as usual or less good, within 3% of the average', () => {
    const earlier = [make(day), make(2 * day), make(3 * day)] // SWOLF 28 each
    const verdict = (spl: number) => {
      const w = make(10 * day, swolfOf(spl))
      return swolfVerdict(w, [...earlier, w], 'all')
    }
    expect(verdict(8)).toEqual({ kind: 'usual', average: 28 })
    expect(verdict(8.8)?.kind).toBe('usual') // 28.8 is 2.9% above
    expect(verdict(9)?.kind).toBe('worse') // 29 is 3.6% above
    expect(verdict(7)?.kind).toBe('better') // 27 is 3.6% below
  })

  it('a stroke tab compares with earlier workouts of that stroke only', () => {
    const noBack = { byStroke: { ...make(1).byStroke, back: NONE } }
    const earlier = [make(day), make(2 * day, noBack), make(3 * day), make(4 * day)]
    const w = make(10 * day)
    expect(swolfVerdict(w, [...earlier, w], 'back')).toMatchObject({ kind: 'usual' })
    expect(swolfVerdict(w, [...earlier.slice(0, 3), w], 'back')).toEqual({ kind: 'tooFew', have: 2 })
  })
})

describe('the list (REQ-004, REQ-005)', () => {
  const ws = [make(1_568_012_152), make(1_565_200_000), make(1_568_700_000), make(1_591_000_000)]

  it('months newest first, with their count and distance', () => {
    const months = byMonth(ws)
    expect(months.map((m) => m.key)).toEqual(['2020-06', '2019-09', '2019-08'])
    expect(months[1]!.workouts.map((w) => w.startEpoch)).toEqual([1_568_700_000, 1_568_012_152])
    expect(months[1]!.distanceM).toBe(800)
  })

  it('previous is older, next is newer', () => {
    const n = neighbours(ws[0]!.key, ws)
    expect(n.older?.startEpoch).toBe(1_565_200_000)
    expect(n.newer?.startEpoch).toBe(1_568_700_000)
    expect(neighbours(ws[3]!.key, ws).newer).toBeUndefined()
  })

  it('times as on the screen', () => {
    expect(duration(2181)).toBe('36:21')
    expect(duration(6330)).toBe('1:45:30')
    expect(duration(59.6)).toBe('1:00')
    expect(minSec(110.6)).toBe('1:51')
  })
})

// ---------------------------------------------------------------- the owner's real workouts

const repo = resolve(__dirname, '../../..')
const watchDir = process.env.SWIMWATCH_WATCH_DIR ?? join(repo, 'watchFiles')
const watches = ['watch1', 'watch2'].filter((w) => existsSync(join(watchDir, w, 'WORKOUTS')))

function realWorkouts(): Saved[] {
  return watches.flatMap((w) => {
    const dir = join(watchDir, w)
    const files = readdirSync(join(dir, 'WORKOUTS')).map((n) => ({ path: `${dir}/WORKOUTS/${n}`, bytes: new Uint8Array(readFileSync(join(dir, 'WORKOUTS', n))) }))
    return decodeWatch(files).workouts.map((x) => {
      const s = workoutDocs(x, 0, false).summary
      return { ...s, key: `${s.deviceId}_${s.startEpoch}` }
    })
  })
}

describe.skipIf(watches.length < 2)('the owner\'s workouts (AC-002, AC-003)', () => {
  const all = realWorkouts()

  it('AC-002: 2019-09-09 06:55 shows 1240 m, 62 lengths, 17 sets, 298 kcal, total 36:21, rest 13:30', () => {
    const w = all.find((x) => x.start.startsWith('2019-09-09T06:55'))!
    const s = tabStats(w, 'all')
    expect([s.distanceM, s.lengths, w.sets, s.calories]).toEqual([1240, 62, 17, 298])
    expect([duration(s.totalS!), duration(s.restS!), duration(s.swimS)]).toEqual(['36:21', '13:30', '22:51'])
    expect(minSec(pace(s, 'm')!)).toBe('1:51')
    expect(s.swolf!.toFixed(1)).toBe('29.4')
    expect(s.mPerStroke!.toFixed(2)).toBe('2.76')
    expect(STROKES.filter((k) => swum(w, k))).not.toContain('fly')
  })

  it('AC-003: for every workout, distance, lengths and calories per stroke add up to All', () => {
    expect(all).toHaveLength(15)
    for (const w of all) {
      const a = tabStats(w, 'all')
      const parts = STROKES.map((k) => tabStats(w, k))
      const sum = (f: (t: typeof a) => number) => parts.reduce((p, t) => p + f(t), 0)
      expect([sum((t) => t.distanceM), sum((t) => t.lengths), sum((t) => t.calories)], w.start).toEqual([a.distanceM, a.lengths, a.calories])
      // Swim time per stroke is the watch's own split; it may differ from All by a few seconds.
      expect(Math.abs(sum((t) => t.swimS) - a.swimS) / a.swimS, w.start).toBeLessThan(0.01)
      expect(sum((t) => t.share ?? 0)).toBeCloseTo(1)
    }
  })
})
