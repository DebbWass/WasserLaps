// Profile and reminders (CR-005, ADR-025, INC-9 part 1). Kept in users/{uid}: `profile`
// (name, birth date, photo), `reminders` (when each reminder was last answered) and
// settings.reminders (which kinds are on). Dates are local calendar dates, "YYYY-MM-DD".

export const NAME_MAX = 60
/** A data URL of a small JPEG (the photo is made small in the browser) stays well below this. */
export const PHOTO_MAX = 60_000

export const AVATARS = ['wave', 'drop', 'fish', 'star', 'sun', 'moon'] as const
export type Avatar = (typeof AVATARS)[number]

export interface Profile {
  name: string
  /** "YYYY-MM-DD", or '' when not given. */
  birthDate: string
  /** '' (the name's first letter), "avatar:<id>", or a "data:image/jpeg;base64,…" URL. */
  photo: string
}

export const EMPTY_PROFILE: Profile = { name: '', birthDate: '', photo: '' }

/** When each reminder was last answered. */
export interface ReminderState {
  /** The year whose birthday reminder was marked done. */
  birthdayDone?: number
  /** The day "Later" was chosen: the birthday reminder comes back on another day. */
  birthdayLater?: string
  /** "YYYY-MM": the month whose weight question was answered (or the month it started). */
  weightMonth?: string
}

export interface ReminderSwitches {
  birthday: boolean
  weight: boolean
}

export const DEFAULT_SWITCHES: ReminderSwitches = { birthday: true, weight: true }

const DATE = /^\d{4}-\d{2}-\d{2}$/
const MONTH = /^\d{4}-\d{2}$/

export function isDate(s: string): boolean {
  if (!DATE.test(s)) return false
  const y = Number(s.slice(0, 4))
  const m = Number(s.slice(5, 7))
  const d = Number(s.slice(8, 10))
  const t = new Date(y, m - 1, d)
  return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d
}

function isPhoto(s: string): boolean {
  if (s === '') return true
  if (s.startsWith('avatar:')) return (AVATARS as readonly string[]).includes(s.slice(7))
  return s.startsWith('data:image/jpeg;base64,') && s.length < PHOTO_MAX
}

/** Keeps only valid values; anything else is left empty. */
export function parseProfile(raw: unknown): Profile {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>
  const name = typeof r.name === 'string' ? r.name.slice(0, NAME_MAX) : ''
  const birthDate = typeof r.birthDate === 'string' && isDate(r.birthDate) ? r.birthDate : ''
  const photo = typeof r.photo === 'string' && isPhoto(r.photo) ? r.photo : ''
  return { name, birthDate, photo }
}

export function parseReminderState(raw: unknown): ReminderState {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>
  const out: ReminderState = {}
  if (typeof r.birthdayDone === 'number' && Number.isInteger(r.birthdayDone)) out.birthdayDone = r.birthdayDone
  if (typeof r.birthdayLater === 'string' && isDate(r.birthdayLater)) out.birthdayLater = r.birthdayLater
  if (typeof r.weightMonth === 'string' && MONTH.test(r.weightMonth)) out.weightMonth = r.weightMonth
  return out
}

export function parseSwitches(raw: unknown): ReminderSwitches {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>
  return { birthday: r.birthday !== false, weight: r.weight !== false }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Today's local calendar date as "YYYY-MM-DD". */
export function localDate(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export const monthOf = (date: string) => date.slice(0, 7)

/** The birthday in a given year; 29 February is kept on 28 February in other years. */
export function birthdayIn(birthDate: string, year: number): string {
  const m = Number(birthDate.slice(5, 7))
  const d = Number(birthDate.slice(8, 10))
  const day = m === 2 && d === 29 && !isDate(`${year}-02-29`) ? 28 : d
  return `${year}-${pad(m)}-${pad(day)}`
}

/** Age in whole years on a given day (both "YYYY-MM-DD"). */
export function ageOn(birthDate: string, today: string): number {
  const by = Number(birthDate.slice(0, 4))
  const ty = Number(today.slice(0, 4))
  return birthdayIn(birthDate, ty) <= today ? ty - by : ty - by - 1
}

/** The year of the latest birthday on or before today. */
export function lastBirthdayYear(birthDate: string, today: string): number {
  const ty = Number(today.slice(0, 4))
  return birthdayIn(birthDate, ty) <= today ? ty : ty - 1
}

export type Reminder = { kind: 'birthday'; age: number; year: number } | { kind: 'weight'; month: string }

/**
 * The reminders to show when the app opens (ADR-025).
 * Birthday: from the birthday on, until marked done for that year; "Later" hides it for
 * the rest of the day. Weight: once a calendar month; the first month only starts the count.
 */
export function dueReminders(profile: Profile, state: ReminderState, switches: ReminderSwitches, today: string): Reminder[] {
  const out: Reminder[] = []
  if (switches.birthday && profile.birthDate && profile.birthDate <= today) {
    const year = lastBirthdayYear(profile.birthDate, today)
    // With nothing saved yet, only this calendar year's birthday counts.
    const done = state.birthdayDone !== undefined ? state.birthdayDone >= year : year < Number(today.slice(0, 4))
    if (!done && state.birthdayLater !== today) out.push({ kind: 'birthday', age: ageOn(profile.birthDate, today), year })
  }
  const month = monthOf(today)
  if (switches.weight && state.weightMonth !== undefined && state.weightMonth < month) out.push({ kind: 'weight', month })
  return out
}

/**
 * What to save with a new birth date: a birthday already past when the date is given is
 * not greeted afterwards (it would come as a surprise months late). Given on the birthday
 * itself, the greeting still comes.
 */
export function birthdayDoneFor(birthDate: string, today: string): number | undefined {
  if (!birthDate || birthDate >= today) return undefined
  const year = lastBirthdayYear(birthDate, today)
  return birthdayIn(birthDate, year) < today ? year : year - 1
}

/** The first letter of the name, for the photo's place when there is none. */
export function initial(name: string): string {
  return [...name.trim()][0]?.toUpperCase() ?? ''
}
