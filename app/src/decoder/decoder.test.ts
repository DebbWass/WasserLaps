// Decoder tests on synthetic files (committed; the owner's files are used only by the golden
// test). Covers AC-009 (broken and foreign files), CR-001 (rebuilt sets, truncated summary)
// and REQ-002 (the workout key).
import { describe, expect, it } from 'vitest'
import { DecodeError, decodeWatch, rebuildSets, readReg } from './decoder'
import { eventMetrics, pacePer100, distanceIn } from './metrics'
import { concat, DEVICE_ID, folder, header, simpleWorkout, sumFile, wrkFile } from './testFiles'

describe('decodeWatch', () => {
  it('decodes a workout: summary, lengths, the watch\'s own sets and its key', () => {
    const w = simpleWorkout()
    const r = decodeWatch(folder({ '00000001.WRK': wrkFile(w), 'WORKOUTS.SUM': sumFile([w]) }))
    expect(r.failures).toEqual([])
    expect(r.deviceId).toBe(DEVICE_ID)
    const [x] = r.workouts
    expect(x!.key).toBe(`${DEVICE_ID}_1568012152`)
    expect(x!.summary.start).toBe('2019-09-09T06:55:52')
    expect(x!.summary.distanceM).toBe(100)
    expect(x!.lengths.map((l) => l.strokes)).toEqual([20, 22, 21, 23])
    expect(x!.sets.map((s) => s.lengths)).toEqual([2, 2])
    expect(x!.setsRebuilt).toBe(false)
    expect(x!.summary.byStroke.freestyle.distanceM).toBe(100)
    expect(Object.values(x!.criticalChecks).every(Boolean)).toBe(true)
  })

  it('finds WORKOUTS/ wherever the picker puts it and ignores other files', () => {
    const w = simpleWorkout()
    const files = [
      ...folder({ '00000001.WRK': wrkFile(w), '00000001.RAW': new Uint8Array([9, 9]) }, 'SWIMWATCH'),
      { path: 'SWIMWATCH/LOG.TXT', bytes: new Uint8Array([65]) },
    ]
    expect(decodeWatch(files).workouts).toHaveLength(1)
  })

  it('wrong folder (no WORKOUTS/) is a clear error', () => {
    expect(() => decodeWatch([{ path: 'Photos/a.jpg', bytes: new Uint8Array(4) }])).toThrow(DecodeError)
  })

  it('a foreign file is reported by name and the other workouts still decode (AC-009)', () => {
    const r = decodeWatch(folder({
      '00000001.WRK': wrkFile(simpleWorkout()),
      '00000002.WRK': new TextEncoder().encode('this is not a watch file at all, just text'),
    }))
    expect(r.workouts.map((w) => w.id)).toEqual(['00000001'])
    expect(r.failures).toEqual([{ file: '00000002.WRK', reason: 'not a swim-wrk file' }])
  })

  it('an unknown chunk type and a file cut off mid-chunk are reported (AC-009)', () => {
    const good = wrkFile(simpleWorkout())
    const unknown = concat([good, new Uint8Array([0x07, 1, 2, 3])])
    const cut = good.subarray(0, good.length - 10)
    const r = decodeWatch(folder({ '00000001.WRK': unknown, '00000002.WRK': cut }))
    expect(r.workouts).toEqual([])
    expect(r.failures[0]!.reason).toMatch(/unknown chunk type 0x7/)
    expect(r.failures[1]!.file).toBe('00000002.WRK')
  })

  it('a workout whose numbers do not add up is rejected with the failed check', () => {
    const w = simpleWorkout()
    const sum = simpleWorkout()
    sum.poolM = 50 // WORKOUTS.SUM says 50 m pool: distance and length count no longer match
    const r = decodeWatch(folder({ '00000001.WRK': wrkFile(w), 'WORKOUTS.SUM': sumFile([sum]) }))
    expect(r.workouts).toEqual([])
    expect(r.failures[0]!.reason).toMatch(/distance = sum of lengths/)
  })

  it('set records that do not add up: imported with a warning and sets rebuilt (CR-001)', () => {
    const w = simpleWorkout()
    w.sets = [[0, 1], [1, 1], [2, 2]] // the watch split the first set in two
    const sum = simpleWorkout() // ...but its summary still counts two sets
    const r = decodeWatch(folder({ '00000001.WRK': wrkFile(w), 'WORKOUTS.SUM': sumFile([sum]) }))
    const [x] = r.workouts
    expect(x!.setsRebuilt).toBe(true)
    expect(x!.sets.map((s) => [s.lengths, s.durationS])).toEqual([[2, 60], [2, 60]])
    expect(x!.warnings.join()).toMatch(/sets rebuilt/)
  })

  it('a truncated summary chunk is skipped with a warning (CR-001)', () => {
    const w = simpleWorkout()
    const r = decodeWatch(folder({ '00000001.WRK': wrkFile(w, { truncatedSummaryAfter: 0 }) }))
    expect(r.failures).toEqual([])
    expect(r.workouts[0]!.warnings.join()).toMatch(/truncated summary chunk at byte \d+ skipped/)
  })

  it('without WORKOUTS.SUM it uses the totals inside the workout file, with a warning', () => {
    const r = decodeWatch(folder({ '00000001.WRK': wrkFile(simpleWorkout()) }))
    expect(r.workouts).toHaveLength(1)
    expect(r.warnings.join()).toMatch(/WORKOUTS.SUM not found/)
  })

  it('checks WORKOUTS.REG when present', () => {
    const w = simpleWorkout()
    const reg = (line: string) => new TextEncoder().encode(`${DEVICE_ID}\nv1.0.2.1\n${line}\n`)
    const ok = decodeWatch(folder({ '00000001.WRK': wrkFile(w), 'WORKOUTS.REG': reg('swim, 2019-09-09 06:55:52, 00000001, 100m') }))
    expect(ok.workouts[0]!.criticalChecks['matches WORKOUTS.REG']).toBe(true)
    const bad = decodeWatch(folder({ '00000001.WRK': wrkFile(w), 'WORKOUTS.REG': reg('swim, 2019-09-09 06:55:52, 00000001, 900m') }))
    expect(bad.failures[0]!.reason).toMatch(/matches WORKOUTS.REG/)
  })

  it('two workouts on one watch get different keys; a second watch gets its own device id', () => {
    const a = simpleWorkout('00000001', 1000)
    const b = simpleWorkout('00000002', 2000)
    const r = decodeWatch(folder({ '00000002.WRK': wrkFile(b), '00000001.WRK': wrkFile(a) }))
    expect(r.workouts.map((w) => w.key)).toEqual([`${DEVICE_ID}_1000`, `${DEVICE_ID}_2000`])
    const other = concat([header('swim-wrk', 'ffffffff0000000011111111'), wrkFile(a).subarray(32)])
    expect(decodeWatch(folder({ '00000001.WRK': other })).workouts[0]!.key).toBe('ffffffff0000000011111111_1000')
  })
})

describe('rebuildSets and readReg', () => {
  it('a pause over 1 s starts a new set; mixed strokes give stroke code 0', () => {
    const l = (startS: number, strokeCode = 3) => ({ kind: 'length' as const, lengths: 1, durationS: 30, startS, strokes: 20, distanceM: 25, strokeCode })
    const sets = rebuildSets([l(0), l(31, 4), l(100)])
    expect(sets.map((s) => [s.lengths, s.strokeCode, s.startS])).toEqual([[2, 0, 0], [1, 3, 100]])
  })

  it('reads the workout lines of WORKOUTS.REG', () => {
    expect(readReg('id\nv1\nswim, 2019-09-09 06:55:52, 00000001, 1240m\r\n').get('00000001')).toEqual(['2019-09-09 06:55:52', '1240m'])
  })
})

describe('metrics', () => {
  const length = { kind: 'length' as const, lengths: 1, durationS: 30, startS: 0, strokes: 20, distanceM: 25, strokeCode: 3 }

  it('SWOLF, distance per stroke and stroke rate of a length', () => {
    expect(eventMetrics(length)).toEqual({ swolf: 50, mPerStroke: 1.25, strokesPerMin: 40 })
  })

  it('a set is measured per average length', () => {
    const set = { ...length, kind: 'set' as const, lengths: 4, durationS: 120, distanceM: 100 }
    expect(eventMetrics(set)).toEqual({ swolf: 50, mPerStroke: 1.25, strokesPerMin: 40 })
  })

  it('no strokes counted: distance per stroke is empty, not infinite', () => {
    expect(eventMetrics({ ...length, strokes: 0 }).mPerStroke).toBeNull()
  })

  it('pace per 100 m and per 100 yd; yards conversion', () => {
    expect(pacePer100(120, 100)).toBe(120)
    expect(pacePer100(120, 100, 'yd')).toBeCloseTo(109.73, 2)
    expect(pacePer100(10, 0)).toBeNull()
    expect(distanceIn(91.44, 'yd')).toBeCloseTo(100, 10)
  })
})
