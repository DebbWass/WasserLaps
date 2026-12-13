import { expect, test, type APIRequestContext } from '@playwright/test'
import { createUser, PASSWORD, signIn, uniqueEmail } from './helpers'

// INC-4: workout list and workout screen (REQ-004..007, REQ-010; AC-002), as in the SC-03 and
// SC-05 wireframes (ADR-019). Workouts are written straight into the emulator here; the
// import that writes them is tested in import.spec.ts.

const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-wasserlaps/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' } // the emulator's admin token, rules bypassed
const DEVICE = 'a1b2c3d4e5f6a7b8c9d03344'

type Value = string | number | boolean | Value[] | { [k: string]: Value }

function encode(v: Value): Record<string, unknown> {
  if (typeof v === 'string') return { stringValue: v }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } }
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])) } }
}

const NONE = { distanceM: 0, swimS: 0, avgStrokesPerLength: 0, calories: 0 }

/** The workout of AC-002 (2019-09-09 06:55): 1240 m, 62 lengths, 17 sets, SWOLF 29.4. */
const SEPT_9 = {
  start: '2019-09-09T06:55:52', startEpoch: 1568012152, distanceM: 1240, lengths: 62, sets: 17, totalS: 2181, restS: 810, swimS: 1371,
  calories: 298, avgStrokesPerLength: 7.258,
  byStroke: {
    free: { distanceM: 1060, swimS: 1160, avgStrokesPerLength: 7.2, calories: 250 },
    back: { distanceM: 100, swimS: 120, avgStrokesPerLength: 8, calories: 25 },
    breast: { distanceM: 80, swimS: 91, avgStrokesPerLength: 8.5, calories: 23 },
    fly: NONE,
  },
}

/** An August workout with SWOLF 31.1 (22.6 s + 8.5 strokes): Sept 9 is better than these. */
const august = (day: number) => ({
  start: `2019-08-${String(day).padStart(2, '0')}T18:00:00`, startEpoch: 1564678800 + day * 86400, distanceM: 1240, lengths: 62, sets: 10,
  totalS: 2000, restS: 600, swimS: 1400, calories: 300, avgStrokesPerLength: 8.5,
  byStroke: { free: { distanceM: 1240, swimS: 1400, avgStrokesPerLength: 8.5, calories: 300 }, back: NONE, breast: NONE, fly: NONE },
})

async function seed(request: APIRequestContext, uid: string, w: typeof SEPT_9, extra: Record<string, Value> = {}) {
  const doc: Record<string, Value> = {
    deviceId: DEVICE, watchWorkoutId: String(w.startEpoch), poolM: 20, watchStrokeRateAvgS: 0, setsRebuilt: false, warnings: [],
    decoderVersion: 1, importedAt: Date.now(), debugCopy: false, ...w, ...extra,
  }
  const fields = Object.fromEntries(Object.entries(doc).map(([k, v]) => [k, encode(v)]))
  const r = await request.patch(`${FIRESTORE}/users/${uid}/workouts/${DEVICE}_${w.startEpoch}`, { headers: OWNER, data: { fields } })
  expect(r.ok(), await r.text()).toBe(true)
}

async function account(request: APIRequestContext, info: Parameters<typeof uniqueEmail>[0]) {
  const email = uniqueEmail(info)
  await createUser(request, email)
  const r = await request.post('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', {
    data: { email, password: PASSWORD, returnSecureToken: true },
  })
  return { email, uid: ((await r.json()) as { localId: string }).localId }
}

test.describe('in English', () => {
  test.use({ locale: 'en-US' })

  test('no workouts yet: says where they come from', async ({ page, request }, info) => {
    const { email } = await account(request, info)
    await signIn(page, email)
    await expect(page.getByRole('heading', { name: 'No workouts yet' })).toBeVisible()
    await page.getByRole('link', { name: 'Import from the watch' }).click()
    await expect(page).toHaveURL(/\/import$/)
  })

  test('list by month, newest first; a workout with its stats, tabs and previous / next', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    for (const d of [5, 7, 8]) await seed(request, uid, august(d))
    await seed(request, uid, SEPT_9)
    await signIn(page, email)

    const months = page.locator('.month-head')
    await expect(months).toHaveCount(2)
    await expect(months.nth(0)).toContainText('September 2019')
    await expect(months.nth(0)).toContainText('1 workout · 1,240 m')
    await expect(months.nth(1)).toContainText('3 workouts · 3,720 m')
    const first = page.locator('.workout-row').first()
    await expect(first).toContainText('09/09/2019 · 06:55')
    await expect(first).toContainText('62 lengths · 36:21 · 298 kcal')

    await first.click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('09/09/2019 · 06:55')
    await expect(page.locator('.workout-head')).toContainText('Watch …3344 · 17 sets · 62 lengths')
    const m = page.locator('.metrics')
    for (const v of ['1,240 m', '1:51', '22:51', '36:21', '13:30', '20 m', '7.3', '2.76 m', '29.4', '298'])
      await expect(m).toContainText(v)
    await expect(m).toContainText('Better than usual')
    await expect(m).toContainText('Your average: 31.1')
    await expect(page.getByRole('tab', { name: 'Butterfly' })).toBeDisabled()

    // Freestyle: its own lengths and share; no total time or rest.
    await page.getByRole('tab', { name: 'Freestyle' }).click()
    await expect(page.getByRole('tab', { name: 'Freestyle' })).toHaveAttribute('aria-selected', 'true')
    await expect(m).toContainText('1,060 m')
    await expect(m).toContainText('53 lengths')
    await expect(m).toContainText('85%')
    await expect(m).not.toContainText('Total time')
    await expect(m).not.toContainText('Rest')

    // SWOLF explained on a tap.
    await page.locator('.swolf').click()
    await expect(m).toContainText('Lower is better')

    // Previous goes to the older workout and keeps the tab; next comes back; the newest has no next.
    await page.getByRole('link', { name: 'Previous workout' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('08/08/2019')
    await expect(page.getByRole('tab', { name: 'Freestyle' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('.metrics')).toContainText('Not enough workouts to compare yet')
    await page.getByRole('link', { name: 'Next workout' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('09/09/2019')
    await expect(page.getByRole('link', { name: 'Next workout' })).toHaveCount(0)
  })

  test('yards: distances and pace in yards', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    await request.patch(`${FIRESTORE}/users/${uid}`, { headers: OWNER, data: { fields: { settings: encode({ language: 'auto', theme: 'dark', units: 'yd' }) } } })
    await seed(request, uid, SEPT_9)
    await signIn(page, email)
    await expect(page.locator('.workout-row').first()).toContainText('1,356 yd')
    await page.locator('.workout-row').first().click()
    await expect(page.locator('.metrics')).toContainText('per 100 yd')
    await expect(page.locator('.metrics')).toContainText('1:41') // 1371 s / 1356.1 yd
  })

  test('offline: a banner, and the workouts already loaded stay', async ({ page, context, request }, info) => {
    const { email, uid } = await account(request, info)
    await seed(request, uid, SEPT_9)
    await signIn(page, email)
    await expect(page.locator('.workout-row')).toHaveCount(1)
    await context.setOffline(true)
    await expect(page.getByRole('status')).toContainText('No internet connection')
    await page.locator('.workout-row').first().click()
    await expect(page.locator('.metrics')).toContainText('1,240 m')
    await context.setOffline(false)
    await expect(page.getByRole('status')).toHaveCount(0)
  })

  test('a workout whose sets were rebuilt says so', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    await seed(request, uid, SEPT_9, { setsRebuilt: true, warnings: ['setsRebuilt'] })
    await signIn(page, email)
    await page.locator('.workout-row').first().click()
    await expect(page.getByText('so they were rebuilt from the lengths')).toBeVisible()
  })
})

test.describe('in Hebrew', () => {
  test.use({ locale: 'he-IL' })

  test('the list and the workout read right to left, gender-neutral', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    await seed(request, uid, SEPT_9)
    await signIn(page, email, PASSWORD, /^כניסה$/)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.locator('.month-head')).toContainText('ספטמבר 2019')
    await expect(page.locator('.month-head')).toContainText('אימון אחד')
    await expect(page.locator('.workout-row')).toContainText('62 בריכות')
    await page.locator('.workout-row').first().click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('9.9.2019')
    await expect(page.getByRole('tab', { name: 'פרפר' })).toBeDisabled()
    await expect(page.locator('.metrics')).toContainText('עוד אין מספיק אימונים להשוואה')
  })
})
