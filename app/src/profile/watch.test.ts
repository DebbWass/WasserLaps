// Watch values and the weight tracking rule (ADR-027).
import { describe, expect, it } from 'vitest'
import { dueReminders, EMPTY_PROFILE, DEFAULT_SWITCHES, ageDiffers } from './profile'
import {
  addsPoint,
  currentWatch,
  disagreeing,
  monthAfter,
  parseWatchValues,
  parseWeightPoint,
  pointOf,
  toKg,
  weightIn,
  type WatchValues,
  type WeightPoint,
} from './watch'

const at = (s: string) => new Date(s).getTime()
const v = (o: Partial<WatchValues> = {}): WatchValues => ({ weight: 72, weightUnit: 'kg', age: 43, sex: 'female', wrist: 'right', readAt: at('2026-12-15T10:00:00'), ...o })
const point = (o: Partial<WeightPoint> = {}): WeightPoint => ({ ...pointOf(v(), 'A', at('2026-11-15T10:00:00')), ...o })

describe('monthAfter', () => {
  it('is the same day of the next month', () => {
    expect(new Date(monthAfter(at('2026-03-15T09:30:00'))).toString()).toBe(new Date('2026-04-15T09:30:00').toString())
    expect(new Date(monthAfter(at('2026-12-15T09:30:00'))).toString()).toBe(new Date('2027-01-15T09:30:00').toString())
  })
  it('keeps the 31st within a shorter month', () => {
    expect(new Date(monthAfter(at('2026-01-31T08:00:00'))).toString()).toBe(new Date('2026-02-28T08:00:00').toString())
    expect(new Date(monthAfter(at('2028-01-31T08:00:00'))).toString()).toBe(new Date('2028-02-29T08:00:00').toString())
  })
})

describe('addsPoint', () => {
  const last = point()
  it('adds the first point', () => {
    expect(addsPoint(null, v(), at('2026-12-15T10:00:00'))).toBe(true)
  })
  it('adds a point at once when weight, its unit, age or sex change', () => {
    const soon = at('2026-11-16T10:00:00')
    expect(addsPoint(last, v({ weight: 71 }), soon)).toBe(true)
    expect(addsPoint(last, v({ weightUnit: 'lb' }), soon)).toBe(true)
    expect(addsPoint(last, v({ age: 44 }), soon)).toBe(true)
    expect(addsPoint(last, v({ sex: 'male' }), soon)).toBe(true)
  })
  it('does not add for the wrist, nor within a month with nothing changed', () => {
    expect(addsPoint(last, v({ wrist: 'left' }), at('2026-11-20T10:00:00'))).toBe(false)
    expect(addsPoint(last, v(), at('2026-12-15T09:59:59'))).toBe(false)
  })
  it('adds when a month has passed with nothing changed (a steady weight still draws a line)', () => {
    expect(addsPoint(last, v(), at('2026-12-15T10:00:00'))).toBe(true)
  })
})

describe('watch values', () => {
  it('keeps only well-formed entries', () => {
    const raw = { A: v(), B: { ...v(), sex: 'x' }, C: 'nonsense', D: { ...v(), weight: 1.5 } }
    expect(Object.keys(parseWatchValues(raw))).toEqual(['A'])
    expect(parseWatchValues(null)).toEqual({})
  })
  it('the watch read last is the current one', () => {
    const all = { A: v({ readAt: 1 }), B: v({ readAt: 2 }) }
    expect(currentWatch(all)?.deviceId).toBe('B')
    expect(currentWatch({})).toBeNull()
  })
  it('lists the other watches that differ, and on what', () => {
    const all = { A: v({ readAt: 1, weight: 70, wrist: 'left' }), B: v({ readAt: 2 }) }
    expect(disagreeing(all)).toEqual([{ deviceId: 'A', values: all.A, fields: ['weight', 'wrist'] }])
    expect(disagreeing({ A: v({ readAt: 1 }), B: v({ readAt: 2 }) })).toEqual([])
  })
  it('reads a weight point back, and refuses a broken one', () => {
    const p = point()
    expect(parseWeightPoint(p)).toEqual(p)
    expect(parseWeightPoint({ ...p, deviceId: 3 })).toBeNull()
  })
  it('converts between kg and lb', () => {
    expect(toKg(165, 'lb')).toBe(74.8)
    const lb = pointOf(v({ weight: 165, weightUnit: 'lb' }), 'A', 0)
    expect(weightIn(lb, 'lb')).toBe(165)
    expect(weightIn(lb, 'kg')).toBe(74.8)
    expect(weightIn(point(), 'lb')).toBe(158.7)
  })
})

describe('age and two-watches reminders', () => {
  const today = '2026-12-15'
  const profile = { ...EMPTY_PROFILE, birthDate: '1983-04-17' } // 43 on this day
  const greeted = { birthdayDone: 2026 } // this year's birthday already answered
  const kinds = (r: { kind: string }[]) => r.map((x) => x.kind)

  it('the age reminder shows when the watch age differs from the birth date', () => {
    const watches = { A: v({ age: 42 }) }
    expect(dueReminders(profile, greeted, DEFAULT_SWITCHES, today, watches)).toEqual([{ kind: 'age', watchAge: 42, age: 43, readAt: watches.A.readAt }])
    expect(dueReminders(profile, greeted, DEFAULT_SWITCHES, today, { A: v() })).toEqual([])
    expect(ageDiffers(profile, watches.A, today)).toBe(43)
    expect(ageDiffers(profile, v(), today)).toBeNull()
  })
  it('"Done" hides it until the next import; "Later" for the day; the switch turns it off', () => {
    const watches = { A: v({ age: 42 }) }
    expect(dueReminders(profile, { ...greeted, ageDone: watches.A.readAt }, DEFAULT_SWITCHES, today, watches)).toEqual([])
    expect(kinds(dueReminders(profile, { ...greeted, ageDone: watches.A.readAt - 1 }, DEFAULT_SWITCHES, today, watches))).toEqual(['age'])
    expect(dueReminders(profile, { ...greeted, ageLater: today }, DEFAULT_SWITCHES, today, watches)).toEqual([])
    expect(dueReminders(profile, greeted, { ...DEFAULT_SWITCHES, age: false }, today, watches)).toEqual([])
  })
  it('gives way to the birthday reminder, which says the same', () => {
    const birthday = { ...EMPTY_PROFILE, birthDate: '1983-12-15' }
    expect(kinds(dueReminders(birthday, {}, DEFAULT_SWITCHES, today, { A: v({ age: 42 }) }))).toEqual(['birthday'])
  })
  it('no birth date or no watch values: no age reminder', () => {
    expect(dueReminders(EMPTY_PROFILE, {}, DEFAULT_SWITCHES, today, { A: v({ age: 42 }) })).toEqual([])
    expect(dueReminders(profile, greeted, DEFAULT_SWITCHES, today, {})).toEqual([])
  })
  it('the watches reminder names the other watch and what differs; Done until the next import', () => {
    const watches = { A: v({ readAt: 1, weight: 70 }), B: v({ readAt: 2 }) }
    const [r] = dueReminders(EMPTY_PROFILE, {}, DEFAULT_SWITCHES, today, watches)
    expect(r).toEqual({ kind: 'watches', deviceId: 'A', fields: ['weight'], values: watches.A, current: watches.B, readAt: 2 })
    expect(dueReminders(EMPTY_PROFILE, { watchesDone: 2 }, DEFAULT_SWITCHES, today, watches)).toEqual([])
    expect(kinds(dueReminders(EMPTY_PROFILE, { watchesDone: 1 }, DEFAULT_SWITCHES, today, watches))).toEqual(['watches'])
    expect(dueReminders(EMPTY_PROFILE, { watchesLater: today }, DEFAULT_SWITCHES, today, watches)).toEqual([])
    expect(dueReminders(EMPTY_PROFILE, {}, { ...DEFAULT_SWITCHES, watches: false }, today, watches)).toEqual([])
  })
})
