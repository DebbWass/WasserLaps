// CSV export (REQ-015, ADR-022): three files, headers in the app's language, chosen units.
import i18next from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { resources } from '../i18n'
import type { DetailDoc } from '../import/workoutDocs'
import { csvFiles, type Translate } from './csv'
import { make } from './testWorkouts'
import { realWorkoutsWithDetail, watches } from './testWorkouts'

let en: Translate
let he: Translate
beforeAll(async () => {
  const make = async (lng: string) => {
    const i = i18next.createInstance()
    await i.init({ resources, lng, interpolation: { escapeValue: false } })
    return (k: string, o?: Record<string, unknown>) => i.t(k, o ?? {})
  }
  en = await make('en')
  he = await make('he')
})

const lines = (text: string) => text.replace(/^\uFEFF/, '').trimEnd().split('\r\n')

const DETAIL: DetailDoc = {
  sets: [{ n: 1, startS: 0, durationS: 40, distanceM: 40, lengths: 2, strokesPerLength: 8, stroke: 'mixed' }],
  lengths: [
    { n: 1, set: 1, startS: 0, durationS: 19, distanceM: 20, strokes: 8, stroke: 'fly', watchStrokeRateS: 0 },
    { n: 2, set: 1, startS: 19, durationS: 21, distanceM: 20, strokes: 8, stroke: 'free', watchStrokeRateS: 0 },
  ],
}

describe('csvFiles', () => {
  it('writes three files with a byte-order mark, CRLF lines and quoted cells where needed', () => {
    const w = make(1568012152)
    const files = csvFiles([w], new Map([[w.key, DETAIL]]), 'm', en, () => 'Pool, lane 2')
    expect(files.map((f) => f.name)).toEqual(['workouts.csv', 'sets.csv', 'lengths.csv'])
    for (const f of files) expect(f.text.startsWith('\uFEFF')).toBe(true)
    const [head, row] = lines(files[0]!.text)
    expect(head).toBe(
      'Date,Time,Watch,Distance (m),Lengths,Sets,Pool length (m),Total time (s),Rest (s),Swim time (s),Pace per 100 m (s),Strokes per length,Distance per stroke (m),SWOLF,Calories',
    )
    expect(row).toBe('2019-09-09,06:55,"Pool, lane 2",400,20,2,20,600,200,400,100,8,2.5,28,100')
    expect(lines(files[1]!.text)[1]).toBe('2019-09-09,06:55,1,Mixed,2,40,40,,100,8,2.5,28')
    expect(lines(files[2]!.text).slice(1)).toEqual(['2019-09-09,06:55,1,1,Butterfly,19,8,27', '2019-09-09,06:55,1,2,Freestyle,21,8,29'])
  })

  it('in yards and in Hebrew', () => {
    const w = make(1568012152)
    const [ws] = csvFiles([w], new Map(), 'yd', he, () => '7808')
    const [head, row] = lines(ws!.text)
    expect(head).toContain('מרחק (יארד)')
    expect(head).toContain('קצב ל־100 יארד (ש\')')
    // 400 m = 437.4 yd; pace 400 s for 437.4 yd = 91.4 s per 100 yd.
    expect(row).toContain(',437.4,')
    expect(row).toContain(',91.4,')
  })
})

describe.skipIf(watches.length < 2)("the owner's workouts", () => {
  it('every workout, set and length, oldest first; 15.10.2019 as on its screen', () => {
    const all = realWorkoutsWithDetail()
    const files = csvFiles(
      all.map((x) => x.summary),
      new Map(all.map((x) => [x.summary.key, x.detail])),
      'm',
      he,
      (id) => id.slice(-4),
    )
    const [ws, ss, ls] = files.map((f) => lines(f.text))
    expect(ws!.length - 1).toBe(15)
    expect(ss!.length - 1).toBe(371)
    expect(ls!.length - 1).toBe(1451)
    expect(ws![1]!.startsWith('2019-08-07,')).toBe(true)
    const oct = ws!.find((l) => l.startsWith('2019-10-15,'))!
    expect(oct).toMatch(/^2019-10-15,16:37,\d{4},1580,79,24,20,3219\.7,1382,1837\.7,116\.3,7\.59,2\.63,30\.9,\d+$/)
    expect(ss!).toContain('2019-10-15,16:37,11,מעורב,4,80,101,36.2,126.3,8,2.5,33.3')
    expect(ls!).toContain('2019-10-15,16:37,11,1,פרפר,29.8,10,39.8')
  })
})

describe('weights.csv (ADR-027)', () => {
  it('is added only when there is weight tracking, oldest first, in the watch\'s unit and in kg', () => {
    const w = make(1568012152)
    expect(csvFiles([w], new Map(), 'm', en, () => 'W').map((f) => f.name)).not.toContain('weights.csv')
    const later = { at: new Date('2026-12-15T09:05:00').getTime(), weight: 165, weightUnit: 'lb' as const, weightKg: 74.8, age: 44, sex: 'male' as const, deviceId: 'B' }
    const first = { at: new Date('2026-11-15T08:00:00').getTime(), weight: 72, weightUnit: 'kg' as const, weightKg: 72, age: 43, sex: 'female' as const, deviceId: 'A' }
    const file = csvFiles([w], new Map(), 'm', en, (id) => `Watch ${id}`, [later, first]).find((f) => f.name === 'weights.csv')!
    expect(lines(file.text)).toEqual([
      'Date,Time,Watch,Weight,Unit,Weight (kg),Age,Sex',
      '2026-11-15,08:00,Watch A,72,kg,72,43,Female',
      '2026-12-15,09:05,Watch B,165,lb,74.8,44,Male',
    ])
    const hebrew = csvFiles([w], new Map(), 'm', he, () => 'ש', [first]).find((f) => f.name === 'weights.csv')!
    expect(lines(hebrew.text)[1]).toBe('2026-11-15,08:00,ש,72,kg,72,43,נקבה')
  })
})

