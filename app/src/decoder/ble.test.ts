// Bluetooth replies (ADR-028, TASK-045): synthetic replies here; the owner's own probe log is
// checked only on her machine, against the same workouts decoded from the watch's files.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  BleError,
  CODE,
  WORKOUT_PARTS,
  readCount,
  readDate,
  readReply,
  readSettings,
  readWorkout,
  request,
  type WorkoutPart,
} from './ble'
import { ConfigError } from './config'
import { decodeWatch } from './decoder'

/** A reply as the watch sends it: aa, a byte the app ignores, code, data, xor, ff, zeros to 20. */
function reply(code: number, data: number[]): Uint8Array {
  const head = [0xaa, 0x08, code, ...data]
  const x = head.reduce((a, b) => a ^ b, 0)
  const out = new Uint8Array(20)
  out.set([...head, x, 0xff])
  return out
}

const time = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, 0]
const be = (n: number) => [n >> 8, n & 0xff]

/** One made-up workout: 1,000 m in 50 lengths of 20 m, 9 sets, 30:00 with 10:00 rest. */
function fakeWorkout(): Record<WorkoutPart, Uint8Array> {
  const data: Record<WorkoutPart, number[]> = {
    part1: [...be(1000), 1, ...be(50), ...be(8), ...be(240), ...be(9)],
    part2: [...time(1800), ...time(600), 0, 2, 0, 0],
    date: [...be(2026), 12, 0, 16, 7, 5, 9],
    freestyle: [...time(900), ...be(800), 1, ...be(8)],
    breaststroke: [...time(150), ...be(100), 1, ...be(9)],
    butterfly: [...time(0), 0, 0, 1, 0, 0],
    backstroke: [...time(150), ...be(100), 1, ...be(7)],
  }
  return Object.fromEntries(WORKOUT_PARTS.map((p) => [p, readReply(reply(CODE[p], data[p]), CODE[p])])) as Record<
    WorkoutPart,
    Uint8Array
  >
}

describe('requests', () => {
  it('are the old app read commands, with the workout index in byte 3', () => {
    expect([...request(CODE.count)]).toEqual([0xaa, 0x00, 0x81, 0xff])
    expect([...request(CODE.part1, 5)]).toEqual([0xaa, 0x08, 0x90, 0x05, 0xff])
  })

  it('refuse anything that is not a read request', () => {
    expect(() => request(0xb2)).toThrow(BleError)
    expect(() => request(0xb4)).toThrow(BleError)
    expect(() => request(CODE.date, 256)).toThrow(BleError)
  })
})

describe('readReply', () => {
  it('returns the data and checks the xor and the end mark', () => {
    expect([...readReply(reply(CODE.count, [6]), CODE.count)]).toEqual([6])
    const bad = reply(CODE.count, [6])
    bad[3] = 7
    expect(() => readReply(bad, CODE.count)).toThrow('damaged')
    expect(() => readReply(reply(CODE.count, [6]), CODE.battery)).toThrow('not a reply')
    expect(() => readReply(new Uint8Array([0xaa, 0x01, 0x81]), CODE.count)).toThrow('too short')
  })

  it('takes the warm-up echo as it is', () => {
    expect(readReply(new Uint8Array([0xaa, 0x00, 0x80, 0xff, 0, 0]), CODE.warmUp)).toHaveLength(0)
  })
})

describe('replies', () => {
  it('count and settings', () => {
    expect(readCount(readReply(reply(CODE.count, [12]), CODE.count))).toBe(12)
    const s = readReply(reply(CODE.settings, [0, 70, 0, 25, 0x4d, 30, 0x4d, 0x52, 0, 0, 0]), CODE.settings)
    expect(readSettings(s)).toEqual({
      weight: 70, weightUnit: 'kg', weightKg: 70, age: 30, sex: 'male', wrist: 'right', pool: 25, poolUnit: 'm',
    })
    s[6] = 0x58
    expect(() => readSettings(s)).toThrow(ConfigError)
  })

  it('a date, as local time read as UTC', () => {
    expect(readDate(new Uint8Array([0x07, 0xea, 12, 0, 16, 7, 5, 9]))).toEqual({
      start: '2026-12-16T07:05:09',
      startEpoch: Date.UTC(2026, 11, 16, 7, 5, 9) / 1000,
    })
    expect(() => readDate(new Uint8Array([0x07, 0xea, 13, 0, 16, 7, 5, 9]))).toThrow('bad date')
  })

  it('a workout from its seven parts', () => {
    expect(readWorkout(fakeWorkout())).toEqual({
      start: '2026-12-16T07:05:09',
      startEpoch: Date.UTC(2026, 11, 16, 7, 5, 9) / 1000,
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
    })
  })

  it('an unknown distance unit is refused, not guessed', () => {
    const w = fakeWorkout()
    w.part1[2] = 0
    expect(() => readWorkout(w)).toThrow('unknown distance unit')
  })
})

// The owner's probe log (SWIMWATCH_BLE_LOG, never committed) against the same watch's files.
const watchDir = process.env.SWIMWATCH_WATCH_DIR ?? join(resolve(__dirname, '../../..'), 'watchFiles')
const logPath = process.env.SWIMWATCH_BLE_LOG ?? ''
const PART_OF: Record<string, WorkoutPart> = {
  'part 1': 'part1', 'part 2': 'part2', date: 'date', free: 'freestyle', breast: 'breaststroke',
  fly: 'butterfly', back: 'backstroke',
}

describe.skipIf(!logPath || !existsSync(logPath))("the owner's probe log", () => {
  it('gives the same summaries as the watch files', () => {
    const replies = new Map<number, Partial<Record<WorkoutPart, Uint8Array>>>()
    let last: { part: WorkoutPart; index: number } | null = null
    for (const line of readFileSync(logPath, 'utf8').split('\n')) {
      const sent = /-> (part 1|part 2|date|free|breast|fly|back) #(\d+):/.exec(line)
      if (sent) { last = { part: PART_OF[sent[1]!]!, index: Number(sent[2]) }; continue }
      const got = /<- ([0-9a-f ]+)$/.exec(line.trim())
      if (got && last) {
        const bytes = new Uint8Array(got[1]!.trim().split(' ').map((h) => parseInt(h, 16)))
        const parts = replies.get(last.index) ?? {}
        parts[last.part] = readReply(bytes, CODE[last.part])
        replies.set(last.index, parts)
        last = null
      }
    }
    expect(replies.size).toBeGreaterThan(0)
    const fromBle = [...replies.values()].map((p) => readWorkout(p as Record<WorkoutPart, Uint8Array>))
    // The watch whose files hold every workout read over Bluetooth.
    const fromFiles = ['watch1', 'watch2'].filter((w) => existsSync(join(watchDir, w, 'WORKOUTS'))).map((w) =>
      decodeWatch(readdirSync(join(watchDir, w, 'WORKOUTS')).map((name) => ({
        path: `${w}/WORKOUTS/${name}`,
        bytes: new Uint8Array(readFileSync(join(watchDir, w, 'WORKOUTS', name))),
      }))).workouts.map((x) => x.summary))
    const files = fromFiles.find((list) => fromBle.every((b) => list.some((s) => s.start === b.start)))
    expect(files).toBeDefined()
    for (const b of fromBle) {
      const s = files!.find((x) => x.start === b.start)!
      expect(b.startEpoch).toBe(s.startEpoch)
      expect(b.distanceM).toBe(s.distanceM)
      expect(b.poolM).toBe(s.poolM)
      expect(b.sets).toBe(s.sets)
      expect(b.calories).toBe(s.calories)
      expect(b.totalS).toBe(Math.floor(s.totalS))
      expect(b.restS).toBe(Math.floor(s.restS))
      expect(b.avgStrokesPerLength).toBe(Math.floor(s.avgStrokesPerLength))
      for (const k of ['freestyle', 'breaststroke', 'butterfly', 'backstroke'] as const) {
        expect(b.byStroke[k].distanceM).toBe(s.byStroke[k].distanceM)
        expect(b.byStroke[k].swimS).toBe(Math.floor(s.byStroke[k].swimS))
        expect(b.byStroke[k].avgStrokesPerLength).toBe(Math.floor(s.byStroke[k].avgStrokesPerLength))
      }
    }
  })
})
