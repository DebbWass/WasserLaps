// INC-7: progress over time (SC-08; CR-003, ADR-020).
import { describe, expect, it } from 'vitest'
import { inPeriod, MIN_STROKE_M, onCharts, periodStart, pools, series, verdict, volume, weekOf, type Point } from './progress'
import { minSec, pace, STROKES, tabStats } from './stats'
import { make, NONE, realWorkouts, watches } from './testWorkouts'

const day = 86_400
const at = (iso: string) => Date.parse(`${iso}Z`) / 1000
const now = new Date(2026, 11, 14, 10, 0, 0)
const points = (...values: number[]): Point[] => values.map((value, i) => ({ key: String(i), start: '', value }))

describe('period, pool and stroke (ADR-020)', () => {
  it('periods count back from today', () => {
    expect(periodStart('3m', now)).toBe('2026-09-14T10:00:00')
    expect(periodStart('1y', now)).toBe('2025-12-14T10:00:00')
    expect(periodStart('all', now)).toBeNull()
    const ws = [make(at('2026-12-01T08:00:00')), make(at('2026-06-01T08:00:00')), make(at('2019-08-07T18:00:00'))]
    expect(inPeriod(ws, '3m', now).map((w) => w.start)).toEqual(['2026-12-01T08:00:00'])
    expect(inPeriod(ws, '1y', now)).toHaveLength(2)
    expect(inPeriod(ws, 'all', now).map((w) => w.start.slice(0, 4))).toEqual(['2019', '2026', '2026'])
  })

  it('pool lengths, the one with the most distance first', () => {
    const ws = [make(1), make(2, { poolM: 25, distanceM: 1000 }), make(3, { poolM: 25.02, distanceM: 500 })]
    expect(pools(ws)).toEqual([
      { poolM: 25, distanceM: 1500 },
      { poolM: 20, distanceM: 400 },
    ])
    expect(pools([])).toEqual([])
  })

  it(`a stroke's charts take a workout only with at least ${MIN_STROKE_M} m of it, in the chosen pool`, () => {
    const w = make(1) // 300 m free, 100 m back
    expect([onCharts(w, 'free', 20), onCharts(w, 'back', 20), onCharts(w, 'fly', 20), onCharts(w, 'all', 20)]).toEqual([true, true, false, true])
    const little = make(2, { byStroke: { ...w.byStroke, back: { distanceM: 80, swimS: 90, avgStrokesPerLength: 11, calories: 20 } } })
    expect(onCharts(little, 'back', 20)).toBe(false)
    expect(onCharts(w, 'free', 25)).toBe(false)
    expect(onCharts(make(3, { byStroke: { free: NONE, back: NONE, breast: NONE, fly: NONE } }), 'free', 20)).toBe(false)
  })
})

describe('measures over time', () => {
  const ws = [make(3 * day), make(day), make(2 * day, { poolM: 25 })]

  it('one point per workout, oldest first, values in the chosen units', () => {
    const pace = series(ws, 'pace', 'free', 20, 'm')
    expect(pace.map((p) => p.key)).toEqual([ws[1]!.key, ws[0]!.key])
    expect(pace[0]!.value).toBeCloseTo(95) // 285 s for 300 m
    expect(series(ws, 'pace', 'free', 20, 'yd')[0]!.value).toBeCloseTo(95 * 0.9144)
    expect(series(ws, 'swolf', 'all', 20, 'm')[0]!.value).toBeCloseTo(28)
    expect(series(ws, 'perStroke', 'all', 20, 'm')[0]!.value).toBeCloseTo(2.5)
    expect(series(ws, 'perStroke', 'all', 20, 'yd')[0]!.value).toBeCloseTo(2.5 / 0.9144)
    expect(series(ws, 'strokes', 'back', 20, 'm')[0]!.value).toBe(11)
    expect(series(ws, 'pace', 'all', 25, 'm')).toHaveLength(1)
  })

  it('no verdict on an empty chart, and none before 3 earlier workouts', () => {
    expect(verdict([], 'pace')).toBeNull()
    expect(verdict(points(100, 100, 90), 'pace')).toEqual({ kind: 'tooFew', have: 2 })
  })

  it('the latest against the average of the chart; lower is better except distance per stroke', () => {
    // average of 100, 100, 100, 88 = 97; 88 is 9% below it
    const lower = points(100, 100, 100, 88)
    expect(verdict(lower, 'pace')).toMatchObject({ kind: 'better', average: 97 })
    expect(verdict(lower, 'swolf')?.kind).toBe('better')
    expect(verdict(lower, 'strokes')?.kind).toBe('better')
    expect(verdict(lower, 'perStroke')?.kind).toBe('worse')
    expect(verdict(points(100, 100, 100, 112), 'perStroke')?.kind).toBe('better')
    expect(verdict(points(100, 100, 100, 104), 'pace')?.kind).toBe('usual') // 3% above 101 is 104.03
  })
})

describe('volume per month or week', () => {
  const ws = [
    make(at('2019-08-07T18:14:57'), { distanceM: 2860 }),
    make(at('2019-08-08T07:58:00'), { distanceM: 1800 }),
    make(at('2019-10-15T16:37:00'), { distanceM: 1580 }),
  ]

  it('everything: from the first workout to the latest, empty months included', () => {
    expect(volume(ws, 'all', 'month', now, 0)).toEqual([
      { key: '2019-08', distanceM: 4660, count: 2 },
      { key: '2019-09', distanceM: 0, count: 0 },
      { key: '2019-10', distanceM: 1580, count: 1 },
    ])
  })

  it('weeks start on Sunday in Hebrew and on Monday in English', () => {
    expect(weekOf('2019-09-09', 0)).toBe('2019-09-08') // a Monday
    expect(weekOf('2019-09-09', 1)).toBe('2019-09-09')
    expect(weekOf('2019-09-08', 1)).toBe('2019-09-02')
    expect(weekOf('2020-01-02', 0)).toBe('2019-12-29')
    const weeks = volume(ws, 'all', 'week', now, 0)
    expect(weeks[0]).toEqual({ key: '2019-08-04', distanceM: 4660, count: 2 })
    expect(weeks.at(-1)).toEqual({ key: '2019-10-13', distanceM: 1580, count: 1 })
    expect(weeks).toHaveLength(11)
  })

  it('a period runs to today; with no workouts in it there is nothing to draw', () => {
    expect(volume(ws, '3m', 'month', now, 0)).toEqual([])
    const recent = [...ws, make(at('2026-11-02T07:00:00'), { distanceM: 1000 })]
    expect(volume(recent, '3m', 'month', now, 0)).toEqual([
      { key: '2026-09', distanceM: 0, count: 0 },
      { key: '2026-10', distanceM: 0, count: 0 },
      { key: '2026-11', distanceM: 1000, count: 1 },
      { key: '2026-12', distanceM: 0, count: 0 },
    ])
  })
})

describe.skipIf(watches.length < 2)("the owner's workouts", () => {
  const all = realWorkouts()

  it('one pool length, 20 m; every workout on the freestyle charts', () => {
    expect(pools(all).map((p) => p.poolM)).toEqual([20])
    expect(series(all, 'pace', 'free', 20, 'm')).toHaveLength(15)
  })

  it('freestyle: latest pace 1:48 better than the usual 1:52; SWOLF 29.5 as usual', () => {
    const pace = series(all, 'pace', 'free', 20, 'm')
    expect(minSec(pace.at(-1)!.value)).toBe('1:48')
    const v = verdict(pace, 'pace')
    expect(v?.kind).toBe('better')
    expect(minSec(v!.kind === 'tooFew' ? 0 : v!.average)).toBe('1:52')
    const swolf = series(all, 'swolf', 'free', 20, 'm')
    expect(swolf.at(-1)!.value.toFixed(1)).toBe('29.5')
    expect(verdict(swolf, 'swolf')?.kind).toBe('usual')
  })

  it('AC-013: every point equals the value on that workout\'s own screen, per stroke', () => {
    for (const tab of ['all', ...STROKES] as const) {
      for (const m of ['pace', 'swolf', 'perStroke', 'strokes'] as const) {
        for (const p of series(all, m, tab, 20, 'm')) {
          const st = tabStats(all.find((w) => w.key === p.key)!, tab)
          const own = { pace: pace(st, 'm'), swolf: st.swolf, perStroke: st.mPerStroke, strokes: st.strokesPerLength }[m]
          expect(p.value, `${tab} ${m} ${p.start}`).toBe(own)
        }
      }
    }
    expect(series(all, 'swolf', 'all', 20, 'm')).toHaveLength(15)
  })

  it('volume: August 2019 has 8 workouts and 16,340 m; 20 months, 29,020 m in all', () => {
    const months = volume(all, 'all', 'month', now, 0)
    expect(months).toHaveLength(20)
    expect(months[0]).toEqual({ key: '2019-08', distanceM: 16340, count: 8 })
    expect(months.reduce((a, b) => a + b.distanceM, 0)).toBe(29020)
    expect(months.reduce((a, b) => a + b.count, 0)).toBe(15)
  })
})
