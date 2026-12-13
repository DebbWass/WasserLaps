// Golden test (NFR-008, AC-002, AC-003): the TypeScript decoder gives exactly the values of
// the Python reference, tools/swimwatch.py, for every workout of both watches.
// Personal watch data is never committed, so this runs only where it exists:
//   SWIMWATCH_WATCH_DIR   folder with watch1/ and watch2/   (default: <repo>/watchFiles)
//   SWIMWATCH_GOLDEN_DIR  folder with watch1.json, watch2.json made by
//                         `python tools/swimwatch.py watchFiles/watchN --json output/golden/watchN.json`
//                         (default: <repo>/output/golden)
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeWatch, STROKES, type WatchEvent } from './decoder'

const repo = resolve(__dirname, '../../..')
const watchDir = process.env.SWIMWATCH_WATCH_DIR ?? join(repo, 'watchFiles')
const goldenDir = process.env.SWIMWATCH_GOLDEN_DIR ?? join(repo, 'output', 'golden')
const watches = ['watch1', 'watch2'].filter(
  (w) => existsSync(join(watchDir, w, 'WORKOUTS')) && existsSync(join(goldenDir, `${w}.json`)),
)

type Py = Record<string, unknown>
const pyEvent = (e: WatchEvent): Py => ({
  kind: e.kind,
  lengths: e.lengths,
  duration_s: e.durationS,
  start_s: e.startS,
  strokes: e.strokes,
  distance_m: e.distanceM,
  stroke_code: e.strokeCode,
  ...(e.watchStrokeRate === undefined ? {} : { watch_stroke_rate: e.watchStrokeRate }),
})

function readFolder(dir: string) {
  return readdirSync(join(dir, 'WORKOUTS')).map((name) => ({
    path: `${dir}/WORKOUTS/${name}`,
    bytes: new Uint8Array(readFileSync(join(dir, 'WORKOUTS', name))),
  }))
}

describe.skipIf(watches.length === 0)('decoder = tools/swimwatch.py (golden)', () => {
  for (const w of watches) {
    const golden = JSON.parse(readFileSync(join(goldenDir, `${w}.json`), 'utf8')) as { workouts: Py[] }
    const result = decodeWatch(readFolder(join(watchDir, w)))

    it(`${w}: every workout decodes, none fails`, () => {
      expect(result.failures).toEqual([])
      expect(result.workouts.map((x) => x.id)).toEqual(golden.workouts.map((g) => g.id))
    })

    for (const g of golden.workouts) {
      it(`${w} workout ${g.id as string}`, () => {
        const t = result.workouts.find((x) => x.id === g.id)!
        const gs = g.summary as Py
        const s = t.summary
        expect(t.deviceId).toBe(g.device_id)
        expect({
          workout: s.workout, start_epoch: s.startEpoch, start: s.start, sets: s.sets, total_s: s.totalS,
          rest_s: s.restS, avg_strokes_per_length: s.avgStrokesPerLength, distance_m: s.distanceM,
          calories: s.calories, watch_stroke_rate_avg: s.watchStrokeRateAvg, pool_m: s.poolM,
          by_stroke: Object.fromEntries(Object.values(STROKES).map((k) => [k, {
            distance_m: s.byStroke[k].distanceM, avg_strokes_per_length: s.byStroke[k].avgStrokesPerLength,
            swim_s: s.byStroke[k].swimS, calories: s.byStroke[k].calories,
          }])),
        }).toEqual(gs)

        const events = g.events as Py[]
        expect(t.lengths.map(pyEvent)).toEqual(events.filter((e) => e.kind === 'length'))
        expect(t.criticalChecks).toEqual(g.critical_checks)
        expect(t.setChecks).toEqual(g.set_checks)
        const setsOk = Object.values(g.set_checks as Record<string, boolean>).every(Boolean)
        expect(t.setsRebuilt).toBe(!setsOk)
        expect(t.sets.map(pyEvent)).toEqual(setsOk ? events.filter((e) => e.kind === 'set') : g.rebuilt_sets)
        for (const warning of g.warnings as string[]) expect(t.warnings).toContain(warning)
      })
    }
  }
})

describe.skipIf(watches.length === 0)('acceptance values from the real files', () => {
  it('AC-002: workout of 2019-09-09 06:55 is 1240 m, 62 lengths, 17 sets, 298 kcal, 36:21, rest 13:30', () => {
    const w = decodeWatch(readFolder(join(watchDir, 'watch2'))).workouts.find((x) => x.summary.start === '2019-09-09T06:55:52')
    expect(w).toBeDefined()
    const s = w!.summary
    expect([s.distanceM, w!.lengths.length, w!.sets.length, s.calories]).toEqual([1240, 62, 17, 298])
    expect([Math.round(s.totalS), Math.round(s.restS)]).toEqual([36 * 60 + 21, 13 * 60 + 30])
  })

  it('CR-001: workout 9 of the second watch imports with rebuilt sets (29)', () => {
    const w = decodeWatch(readFolder(join(watchDir, 'watch1'))).workouts.find((x) => x.id === '00000009')
    expect(w?.setsRebuilt).toBe(true)
    expect(w?.sets.length).toBe(29)
  })
})
