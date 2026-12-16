import { describe, expect, it } from 'vitest'
import type { BleWorkout } from '../decoder/ble'
import { bleDeviceId, planBle, type Existing } from './bleImport'
import { bleWorkoutDoc } from './workoutDocs'

const usb = (start: string, deviceId = 'dev1'): Existing => ({ start, deviceId, summaryOnly: false })
const ble = (start: string, deviceId = 'ble-ab'): Existing => ({ start, deviceId, summaryOnly: true })

describe('planBle', () => {
  const starts = ['2026-01-01T07:00:00', '2026-01-02T07:00:00', '2026-01-03T07:00:00', '2026-01-04T07:00:00']

  it('reads only workouts not in the account and not deleted', () => {
    const plan = planBle(starts, [usb(starts[0]!), ble(starts[2]!)], new Set([starts[1]!]))
    expect(plan).toEqual({ toRead: [3], alreadyImported: 2, deletedBefore: 1, learned: 'dev1' })
  })

  it('learns the watch only from a workout imported by USB', () => {
    expect(planBle(starts, [ble(starts[0]!)], new Set()).learned).toBeNull()
    expect(planBle(starts, [], new Set())).toEqual({ toRead: [0, 1, 2, 3], alreadyImported: 0, deletedBefore: 0, learned: null })
  })
})

describe('bleDeviceId', () => {
  it('remembered first, then learned, then made from the Bluetooth id', () => {
    expect(bleDeviceId('ab', 'dev1', 'dev2')).toBe('dev1')
    expect(bleDeviceId('ab', undefined, 'dev2')).toBe('dev2')
    expect(bleDeviceId('ab', undefined, null)).toBe('ble-ab')
  })
})

describe('bleWorkoutDoc', () => {
  const b: BleWorkout = {
    start: '2026-12-16T07:05:09',
    startEpoch: 1797318309,
    distanceM: 1000,
    lengths: 50,
    poolM: 20,
    sets: 9,
    totalS: 1800,
    restS: 600,
    calories: 240,
    avgStrokesPerLength: 8,
    byStroke: {
      freestyle: { distanceM: 800, swimS: 900, avgStrokesPerLength: 8 },
      breaststroke: { distanceM: 100, swimS: 150, avgStrokesPerLength: 9 },
      butterfly: { distanceM: 0, swimS: 0, avgStrokesPerLength: 0 },
      backstroke: { distanceM: 100, swimS: 150, avgStrokesPerLength: 7 },
    },
  }

  it('is a summary with no debug copy, swim time and stroke keys as for USB', () => {
    const d = bleWorkoutDoc(b, 'dev1', 'ab', 5)
    expect(d).toMatchObject({
      deviceId: 'dev1', startEpoch: 1797318309, swimS: 1200, lengths: 50, sets: 9, summaryOnly: true, bleId: 'ab',
      debugCopy: false, importedAt: 5, warnings: [], setsRebuilt: false,
    })
    expect(d.byStroke.free).toEqual({ distanceM: 800, swimS: 900, avgStrokesPerLength: 8, calories: 0 })
    expect(Object.keys(d.byStroke).sort()).toEqual(['back', 'breast', 'fly', 'free'])
  })

  it('flags an unusual pool as a USB import does', () => {
    expect(bleWorkoutDoc({ ...b, poolM: 22.86 }, 'dev1', 'ab', 5).warnings).toEqual(['unusualPool'])
  })
})
