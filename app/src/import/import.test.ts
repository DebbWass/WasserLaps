import { describe, expect, it } from 'vitest'
import { decodeWatch } from '../decoder/decoder'
import { folder, simpleWorkout, wrkFile } from '../decoder/testFiles'
import { cutoff } from './cleanup'
import { failureKind, filesToRead, type PickedFile } from './importer'
import { unusualPool, workoutDocs } from './workoutDocs'

const picked = (path: string, size = 10): PickedFile => ({ path, size, read: async () => new ArrayBuffer(0) })

describe('filesToRead', () => {
  it('takes .WRK, .SUM and .REG from WORKOUTS/ and LOG.TXT beside it, never .RAW', () => {
    const r = filesToRead([
      picked('watch1/LOG.TXT'),
      picked('watch1/WCONFIG.BIN'),
      picked('watch1/WORKOUTS/00000001.RAW', 4_000_000),
      picked('watch1/WORKOUTS/00000001.WRK'),
      picked('watch1/WORKOUTS/WORKOUTS.SUM'),
      picked('watch1/WORKOUTS/WORKOUTS.REG'),
      picked('watch1/other/LOG.TXT'),
    ])
    expect(r.workouts.map((f) => f.path)).toEqual([
      'watch1/WORKOUTS/00000001.WRK',
      'watch1/WORKOUTS/WORKOUTS.SUM',
      'watch1/WORKOUTS/WORKOUTS.REG',
    ])
    expect(r.log?.path).toBe('watch1/LOG.TXT')
    expect(r.config?.path).toBe('watch1/WCONFIG.BIN')
    expect(r.workoutsChosen).toBe(false)
  })

  it('also works when the WORKOUTS folder itself is chosen, and finds nothing elsewhere', () => {
    const chosen = filesToRead([picked('WORKOUTS/00000002.WRK'), picked('WORKOUTS/WORKOUTS.SUM')])
    expect(chosen.workouts).toHaveLength(2)
    expect(chosen.log).toBeUndefined()
    expect(chosen.workoutsChosen).toBe(true) // LOG.TXT is outside the choice (BUG-002)
    // A drive chosen at its root: the paths start with WORKOUTS/ and LOG.TXT is there too.
    const root = filesToRead([picked('LOG.TXT'), picked('WORKOUTS/00000002.WRK')])
    expect(root.log?.path).toBe('LOG.TXT')
    expect(root.workoutsChosen).toBe(false)
    // A drive root with the watch's settings but no log is not taken for the WORKOUTS folder.
    const noLog = filesToRead([picked('WCONFIG.BIN'), picked('WORKOUTS/00000002.WRK')])
    expect(noLog.config?.path).toBe('WCONFIG.BIN')
    expect(noLog.workoutsChosen).toBe(false)
    expect(chosen.config).toBeUndefined()
    expect(filesToRead([picked('Photos/IMG_1.JPG'), picked('Photos/a.WRK')]).workouts).toHaveLength(0)
  })
})

describe('failureKind', () => {
  it('sorts decoder reasons into what the report says', () => {
    expect(failureKind('not a swim-wrk file')).toBe('foreign')
    expect(failureKind('ends inside a chunk at byte 100')).toBe('damaged')
    expect(failureKind('no workout summary')).toBe('damaged')
    expect(failureKind('checks failed: distance = sum of lengths')).toBe('inconsistent')
    expect(failureKind('something new')).toBe('other')
  })
})

describe('workoutDocs', () => {
  const w = decodeWatch(folder({ '00000001.WRK': wrkFile(simpleWorkout()) })).workouts[0]!

  it('keeps the summary small and the sets and lengths in the detail document', () => {
    const { summary, detail } = workoutDocs(w, 1765600000000, true)
    expect(summary).toMatchObject({
      deviceId: w.deviceId,
      startEpoch: 1568012152,
      distanceM: 100,
      poolM: 25,
      lengths: 4,
      sets: 2,
      swimS: summary.totalS - summary.restS,
      importedAt: 1765600000000,
      debugCopy: true,
      warnings: [],
    })
    expect(`${summary.deviceId}_${summary.startEpoch}`).toBe(w.key)
    expect(summary.byStroke.free?.distanceM).toBe(100)
    expect(detail.sets.map((s) => [s.n, s.lengths, s.stroke])).toEqual([[1, 2, 'free'], [2, 2, 'free']])
    expect(detail.lengths.map((l) => l.set)).toEqual([1, 1, 2, 2])
    expect(detail.lengths[1]).toMatchObject({ n: 2, strokes: 22, distanceM: 25, stroke: 'free' })
  })

  it('warns about rebuilt sets and unusual pool lengths', () => {
    expect(workoutDocs({ ...w, setsRebuilt: true }, 0, true).summary.warnings).toEqual(['setsRebuilt'])
    expect(unusualPool(25)).toBe(false)
    expect(unusualPool(100 / 3)).toBe(false)
    expect(unusualPool(22.86)).toBe(true) // 25 yards
  })
})

describe('cleanup cutoff', () => {
  it('is three calendar months back', () => {
    expect(new Date(cutoff(new Date(2026, 11, 13, 12).getTime()))).toEqual(new Date(2026, 8, 13, 12))
    expect(new Date(cutoff(new Date(2026, 1, 1).getTime()))).toEqual(new Date(2025, 10, 1))
  })
})
