import { describe, expect, it } from 'vitest'
import {
  ageOn,
  birthdayDoneFor,
  birthdayIn,
  DEFAULT_SWITCHES,
  dueReminders,
  EMPTY_PROFILE,
  initial,
  isDate,
  localDate,
  parseProfile,
  parseReminderState,
  parseSwitches,
} from './profile'

// CR-005, ADR-025: profile values and when each reminder shows.

const born = (birthDate: string) => ({ ...EMPTY_PROFILE, birthDate })

describe('dates and age', () => {
  it('accepts real calendar dates only', () => {
    expect(isDate('1983-04-17')).toBe(true)
    expect(isDate('2024-02-29')).toBe(true)
    expect(isDate('2023-02-29')).toBe(false)
    expect(isDate('1983-13-01')).toBe(false)
    expect(isDate('17.04.1983')).toBe(false)
  })

  it('gives the local calendar date', () => {
    expect(localDate(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05')
  })

  it('counts age in whole years, a year more from the birthday on', () => {
    expect(ageOn('1983-04-17', '2026-04-16')).toBe(42)
    expect(ageOn('1983-04-17', '2026-04-17')).toBe(43)
    expect(ageOn('1983-04-17', '2026-12-31')).toBe(43)
  })

  it('keeps 29 February on 28 February in other years', () => {
    expect(birthdayIn('2000-02-29', 2026)).toBe('2026-02-28')
    expect(birthdayIn('2000-02-29', 2028)).toBe('2028-02-29')
    expect(ageOn('2000-02-29', '2026-02-28')).toBe(26)
    expect(ageOn('2000-02-29', '2026-02-27')).toBe(25)
  })
})

describe('reading saved values', () => {
  it('keeps valid values and drops the rest', () => {
    expect(parseProfile({ name: 'Dana', birthDate: '1983-04-17', photo: 'avatar:fish' })).toEqual({
      name: 'Dana', birthDate: '1983-04-17', photo: 'avatar:fish',
    })
    expect(parseProfile({ name: 5, birthDate: '1983-02-30', photo: 'avatar:dragon' })).toEqual(EMPTY_PROFILE)
    expect(parseProfile({ photo: 'data:image/png;base64,AAAA' }).photo).toBe('')
    expect(parseProfile({ photo: 'data:image/jpeg;base64,AAAA' }).photo).toBe('data:image/jpeg;base64,AAAA')
    expect(parseProfile(undefined)).toEqual(EMPTY_PROFILE)
  })

  it('reminder switches are on unless turned off', () => {
    expect(parseSwitches(undefined)).toEqual(DEFAULT_SWITCHES)
    expect(parseSwitches({ weight: false })).toEqual({ birthday: true, weight: false, age: true, watches: true })
  })

  it('reminder state keeps known fields only', () => {
    expect(parseReminderState({ birthdayDone: 2026, birthdayLater: 'x', weightMonth: '2026-12', other: 1 })).toEqual({
      birthdayDone: 2026, weightMonth: '2026-12',
    })
  })

  it('the first letter of the name, in any script', () => {
    expect(initial('  dana')).toBe('D')
    expect(initial('דנה')).toBe('ד')
    expect(initial('')).toBe('')
  })
})

describe('birthday reminder', () => {
  const on = DEFAULT_SWITCHES

  it('shows from the birthday on, with the new age', () => {
    expect(dueReminders(born('1983-04-17'), {}, on, '2026-04-16')).toEqual([])
    expect(dueReminders(born('1983-04-17'), {}, on, '2026-04-17')).toEqual([{ kind: 'birthday', age: 43, year: 2026 }])
    expect(dueReminders(born('1983-04-17'), {}, on, '2026-06-01')).toEqual([{ kind: 'birthday', age: 43, year: 2026 }])
  })

  it('goes once done for the year, and comes back the next year', () => {
    expect(dueReminders(born('1983-04-17'), { birthdayDone: 2026 }, on, '2026-04-20')).toEqual([])
    expect(dueReminders(born('1983-04-17'), { birthdayDone: 2026 }, on, '2027-04-17')).toEqual([{ kind: 'birthday', age: 44, year: 2027 }])
  })

  it('"Later" hides it for the rest of the day only', () => {
    expect(dueReminders(born('1983-04-17'), { birthdayLater: '2026-04-17' }, on, '2026-04-17')).toEqual([])
    expect(dueReminders(born('1983-04-17'), { birthdayLater: '2026-04-17' }, on, '2026-04-18')).toHaveLength(1)
  })

  it('a birthday late in December still shows after New Year', () => {
    expect(dueReminders(born('1983-12-30'), { birthdayDone: 2025 }, on, '2027-01-02')).toEqual([{ kind: 'birthday', age: 43, year: 2026 }])
  })

  it('a birth date given after this year\'s birthday is not greeted until the next one', () => {
    expect(birthdayDoneFor('1983-04-17', '2026-12-15')).toBe(2026)
    expect(birthdayDoneFor('1983-12-20', '2026-12-15')).toBe(2025)
    expect(birthdayDoneFor('1983-12-15', '2026-12-15')).toBe(2025) // on the day itself: greeted
    expect(birthdayDoneFor('', '2026-12-15')).toBeUndefined()
    const state = { birthdayDone: birthdayDoneFor('1983-12-15', '2026-12-15') }
    expect(dueReminders(born('1983-12-15'), state, on, '2026-12-15')).toEqual([{ kind: 'birthday', age: 43, year: 2026 }])
  })

  it('none without a birth date, or when switched off', () => {
    expect(dueReminders(EMPTY_PROFILE, {}, on, '2026-04-17')).toEqual([])
    expect(dueReminders(born('1983-04-17'), {}, { ...on, birthday: false }, '2026-04-17')).toEqual([])
  })
})

describe('monthly weight question', () => {
  const on = DEFAULT_SWITCHES

  it('the first month only starts the count', () => {
    expect(dueReminders(EMPTY_PROFILE, {}, on, '2026-12-15')).toEqual([])
  })

  it('shows in a later month until answered', () => {
    expect(dueReminders(EMPTY_PROFILE, { weightMonth: '2026-12' }, on, '2026-12-31')).toEqual([])
    expect(dueReminders(EMPTY_PROFILE, { weightMonth: '2026-12' }, on, '2027-01-01')).toEqual([{ kind: 'weight', month: '2027-01' }])
    expect(dueReminders(EMPTY_PROFILE, { weightMonth: '2027-01' }, on, '2027-01-20')).toEqual([])
  })

  it('none when switched off', () => {
    expect(dueReminders(EMPTY_PROFILE, { weightMonth: '2026-11' }, { ...on, weight: false }, '2026-12-15')).toEqual([])
  })
})
