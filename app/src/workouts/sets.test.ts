// Set chart and set list (SC-05; REQ-008, REQ-009, ADR-021, AC-004).
import { describe, expect, it } from 'vitest'
import type { DetailDoc } from '../import/workoutDocs'
import { measureOf, MEASURES } from './progress'
import { onTab, partsOn, setRows, strokesOf, swimMeasure, ticks, NUMBER_STEPS, TIME_STEPS } from './sets'
import { STROKES, tabStats } from './stats'
import { realWorkoutsWithDetail, watches } from './testWorkouts'

const len = (n: number, set: number, startS: number, durationS: number, strokes: number, stroke: DetailDoc['lengths'][number]['stroke']) => ({
  n,
  set,
  startS,
  durationS,
  distanceM: 20,
  strokes,
  stroke,
  watchStrokeRateS: 0,
})

/** Set 1: 2 lengths free. Set 2: a mixed set, back, back, free. Set 3: 1 length breast. */
const DETAIL: DetailDoc = {
  sets: [
    { n: 1, startS: 10, durationS: 40, distanceM: 40, lengths: 2, strokesPerLength: 8, stroke: 'free' },
    { n: 2, startS: 80, durationS: 75, distanceM: 60, lengths: 3, strokesPerLength: 7, stroke: 'mixed' },
    { n: 3, startS: 200, durationS: 30, distanceM: 20, lengths: 1, strokesPerLength: 9, stroke: 'breast' },
  ],
  lengths: [
    len(1, 1, 10, 20, 8, 'free'),
    len(2, 1, 30, 20, 8, 'free'),
    len(3, 2, 80, 26, 6, 'back'),
    len(4, 2, 106, 24, 6, 'back'),
    len(5, 2, 130, 25, 9, 'free'),
    len(6, 3, 200, 30, 9, 'breast'),
  ],
}

describe('setRows', () => {
  const rows = setRows(DETAIL)

  it('keeps a one-stroke set whole and splits a mixed set by stroke, in order', () => {
    expect(rows.map((r) => strokesOf(r))).toEqual([['free'], ['back', 'free'], ['breast']])
    const [back, free] = rows[1]!.parts
    expect(back).toMatchObject({ set: 2, stroke: 'back', startS: 80, durationS: 50, distanceM: 40, lengths: 2, strokes: 12, fromM: 40 })
    expect(free).toMatchObject({ set: 2, stroke: 'free', startS: 130, durationS: 25, distanceM: 20, lengths: 1, strokes: 9, fromM: 80 })
    expect(rows[2]!.parts[0]!.fromM).toBe(100)
  })

  it('gives the rest before the next set, none after the last', () => {
    expect(rows.map((r) => r.restAfterS)).toEqual([30, 45, null])
  })

  it('shows a stroke part on a stroke tab, and leaves out sets without it', () => {
    expect(onTab(rows[1]!, 'all')).toBe(rows[1])
    expect(onTab(rows[1]!, 'free')).toEqual({ durationS: 25, distanceM: 20, lengths: 1, strokes: 9 })
    expect(onTab(rows[0]!, 'free')).toBe(rows[0])
    expect(onTab(rows[2]!, 'free')).toBeNull()
    expect(partsOn(rows, 'free').map((p) => p.set)).toEqual([1, 2])
    expect(partsOn(rows, 'all')).toHaveLength(4)
  })

  it('works out each measure', () => {
    const s = { durationS: 50, distanceM: 40, lengths: 2, strokes: 12 }
    expect(swimMeasure(s, 'pace', 'm')).toBe(125)
    expect(swimMeasure(s, 'swolf', 'm')).toBe(31)
    expect(swimMeasure(s, 'perStroke', 'm')).toBeCloseTo(40 / 12)
    expect(swimMeasure(s, 'strokes', 'm')).toBe(6)
    expect(swimMeasure({ ...s, strokes: 0 }, 'perStroke', 'm')).toBeNull()
    expect(swimMeasure(s, 'pace', 'yd')).toBeCloseTo((50 / (40 / 0.9144)) * 100)
  })
})

describe('ticks', () => {
  it('steps from zero past the largest value', () => {
    expect(ticks(140, TIME_STEPS)).toEqual([0, 60, 120, 180])
    expect(ticks(120, TIME_STEPS)).toEqual([0, 30, 60, 90, 120])
    expect(ticks(1580, NUMBER_STEPS)).toEqual([0, 500, 1000, 1500, 2000])
    expect(ticks(6.7, NUMBER_STEPS)).toEqual([0, 2, 4, 6, 8])
    expect(ticks(0, NUMBER_STEPS)).toEqual([0])
  })
})

describe.skipIf(watches.length < 2)("the owner's workouts", () => {
  const all = realWorkoutsWithDetail()

  it('AC-004: the medley sets of 15.10.2019 show butterfly, backstroke, breaststroke, freestyle', () => {
    const w = all.find((x) => x.summary.start.startsWith('2019-10-15'))!
    const rows = setRows(w.detail)
    expect(rows).toHaveLength(24)
    for (const n of [11, 12, 13, 14, 15, 16]) expect(strokesOf(rows[n - 1]!)).toEqual(['fly', 'back', 'breast', 'free'])
    // The bars of the chart run in that order too.
    const bars = partsOn(rows, 'all').filter((p) => p.set === 11)
    expect(bars.map((p) => p.stroke)).toEqual(['fly', 'back', 'breast', 'free'])
    expect(bars.map((p) => p.fromM)).toEqual([720, 740, 760, 780])
  })

  it('the bars add up to the workout, and each stroke to its tab', () => {
    for (const { summary: w, detail } of all) {
      const rows = setRows(detail)
      const parts = partsOn(rows, 'all')
      expect(parts.reduce((a, p) => a + p.distanceM, 0)).toBeCloseTo(w.distanceM, 6)
      expect(parts.reduce((a, p) => a + p.lengths, 0)).toBe(w.lengths)
      expect(rows.reduce((a, r) => a + r.durationS, 0)).toBeCloseTo(w.swimS, 0)
      for (const tab of STROKES) {
        const mine = partsOn(rows, tab)
        const st = tabStats(w, tab)
        expect(mine.reduce((a, p) => a + p.distanceM, 0), `${w.start} ${tab}`).toBeCloseTo(st.distanceM, 6)
        // A stroke's time on its tab comes from its lengths; a whole set shows the watch's own
        // set time, which can hold a few seconds more than its lengths.
        const extra = rows
          .filter((r) => r.parts.length === 1 && r.parts[0]!.stroke === tab)
          .reduce((a, r) => a + Math.abs(r.durationS - r.lengthsList.reduce((b, l) => b + l.durationS, 0)), 0)
        if (mine.length) expect(Math.abs(mine.reduce((a, p) => a + p.durationS, 0) - st.swimS), `${w.start} ${tab}`).toBeLessThan(extra + 0.5)
      }
    }
  })

  it('the dashed line is the value in the stats above the chart', () => {
    const { summary: w } = all.find((x) => x.summary.start.startsWith('2019-10-15'))!
    expect(measureOf(w, 'pace', 'all', 'm')).toBeCloseTo(116.3, 1)
    expect(measureOf(w, 'pace', 'back', 'm')).toBeCloseTo(113.1, 1)
    for (const m of MEASURES) expect(measureOf(w, m, 'all', 'm')).not.toBeNull()
  })
})
