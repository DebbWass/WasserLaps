import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { PASSWORD, signIn, signOut } from './helpers'
import { account, DEVICE, encode, FIRESTORE, MEDLEY, MEDLEY_DETAIL, OWNER, seed, seedDetail } from './seed'

// INC-6 (ADR-022): delete a workout with confirmation, CSV export as a ZIP of three files,
// install, every workout offline, sign-out clears the device, yards on the set chart and list.

const KEY = `${DEVICE}_${MEDLEY.startEpoch}`
const EARLIER = { ...MEDLEY, start: '2019-10-08T16:37:57', startEpoch: MEDLEY.startEpoch - 7 * 86400 }

async function twoWorkouts(page: Page, request: Parameters<typeof seed>[0], info: Parameters<typeof account>[1], opts: { hebrew?: boolean; units?: 'm' | 'yd' } = {}) {
  const { email, uid } = await account(request, info)
  if (opts.units) {
    await request.patch(`${FIRESTORE}/users/${uid}`, { headers: OWNER, data: { fields: { settings: encode({ language: 'auto', theme: 'dark', units: opts.units }) } } })
  }
  for (const w of [EARLIER, MEDLEY]) {
    await seed(request, uid, w)
    await seedDetail(request, uid, w.startEpoch, MEDLEY_DETAIL)
  }
  await signIn(page, email, PASSWORD, opts.hebrew ? /^כניסה$/ : undefined)
  return { email, uid }
}

/** Reads back a stored-only ZIP (the export's own format) through its central directory. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const end = bytes.length - 22
  let at = v.getUint32(end + 16, true)
  const out = new Map<string, string>()
  const dec = new TextDecoder('utf-8', { ignoreBOM: true })
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    const size = v.getUint32(at + 20, true)
    const nameLen = v.getUint16(at + 28, true)
    const local = v.getUint32(at + 42, true)
    const start = local + 30 + v.getUint16(local + 26, true)
    out.set(dec.decode(bytes.subarray(at + 46, at + 46 + nameLen)), dec.decode(bytes.subarray(start, start + size)))
    at += 46 + nameLen
  }
  return out
}

test.describe('in English', () => {
  test.use({ locale: 'en-US' })

  test('delete: a confirmation that names the workout; it goes everywhere and is remembered', async ({ page, request }, info) => {
    const { uid } = await twoWorkouts(page, request, info)
    await page.goto(`/workouts/${KEY}`)
    const dialog = page.getByRole('dialog')

    // Cancel keeps it.
    await page.getByRole('button', { name: 'Delete workout' }).click()
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('heading')).toHaveText('Delete the workout of 15/10/2019, 16:37?')
    await expect(dialog).toContainText('160 m · 3 sets · 8 lengths · 5:45')
    await expect(dialog).toContainText('This cannot be undone.')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.locator('.metrics')).toContainText('160 m')

    await page.getByRole('button', { name: 'Delete workout' }).click()
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('status')).toHaveText('The workout of 15/10/2019 was deleted.')
    await expect(page.locator('.workout-row')).toHaveCount(1)

    const path = `${FIRESTORE}/users/${uid}/workouts/${KEY}`
    for (const p of [path, `${path}/detail/data`, `${path}/debug/wrk`]) expect((await request.get(p, { headers: OWNER })).status()).toBe(404)
    const mark = await request.get(`${FIRESTORE}/users/${uid}/deleted/${KEY}`, { headers: OWNER })
    expect(mark.ok()).toBe(true)
    const fields = ((await mark.json()) as { fields: Record<string, Record<string, string>> }).fields
    expect(fields.start!.stringValue).toBe(MEDLEY.start)
  })

  test('export: one ZIP with workouts, sets and lengths, in the chosen units', async ({ page, request }, info) => {
    await twoWorkouts(page, request, info, { units: 'yd' })
    await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
    const card = page.locator('section', { has: page.getByRole('heading', { name: 'Data', exact: true }) })
    await expect(card).toContainText('Export everything: 2 workouts, 6 sets, 16 lengths.')
    await expect(card).toContainText('Values in the chosen units (Yards)')
    const [file] = await Promise.all([page.waitForEvent('download'), card.getByRole('button', { name: 'Export to CSV' }).click()])
    expect(file.suggestedFilename()).toMatch(/^wasserlaps-\d{4}-\d{2}-\d{2}\.zip$/)
    const files = unzip(new Uint8Array(readFileSync((await file.path())!)))
    expect([...files.keys()]).toEqual(['workouts.csv', 'sets.csv', 'lengths.csv'])
    const rows = (name: string) => files.get(name)!.replace(/^\uFEFF/, '').trimEnd().split('\r\n')
    expect(files.get('workouts.csv')!.startsWith('\uFEFF')).toBe(true)
    expect(rows('workouts.csv')).toHaveLength(3)
    expect(rows('workouts.csv')[0]).toContain('Distance (yd)')
    // 160 m = 175 yd; 183 s for it = 104.6 s per 100 yd.
    expect(rows('workouts.csv')[2]).toMatch(/^2019-10-15,16:37,3344,175,8,3,21\.9,345,162,183,104\.6,/)
    expect(rows('sets.csv')).toHaveLength(7)
    expect(rows('sets.csv')[5]).toBe('2019-10-15,16:37,2,Mixed,4,87.5,98,102,112,8,2.73,32.5')
    expect(rows('lengths.csv')).toHaveLength(17)
  })

  test('yards on the set chart and list', async ({ page, request }, info) => {
    await twoWorkouts(page, request, info, { units: 'yd' })
    await page.goto(`/workouts/${KEY}`)
    await expect(page.locator('.sets-card .legend')).toContainText('Workout average 1:45')
    const row = page.locator('.set-list li').nth(1)
    await expect(row).toContainText('87 yd')
    await expect(row).toContainText('1:52')
    await expect(page.locator('.set-chart .axis-name')).toHaveText('yd')
  })

  test('offline: every workout opens with its sets; delete and export wait for a connection', async ({ page, context, request }, info) => {
    await twoWorkouts(page, request, info)
    await expect(page.locator('.workout-row')).toHaveCount(2)
    await page.waitForTimeout(2000) // the sets are kept on the device in the background
    await context.setOffline(true)
    // Neither workout was opened before, yet both open with their chart and list.
    for (const row of [0, 1]) {
      await page.getByRole('navigation').getByRole('link', { name: 'Workouts' }).click()
      await page.locator('.workout-row').nth(row).click()
      await expect(page.locator('.set-chart rect.bar')).toHaveCount(6)
      await expect(page.locator('.set-list li')).toHaveCount(3)
    }
    await expect(page.getByRole('button', { name: 'Delete workout' })).toBeDisabled()
    await expect(page.getByText('Deleting needs an internet connection.')).toBeVisible()
    await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
    await expect(page.getByRole('button', { name: 'Export to CSV' })).toBeDisabled()
    await expect(page.getByText('Exporting needs an internet connection.')).toBeVisible()
    await context.setOffline(false)
  })

  test('sign out deletes the copy kept on the device', async ({ page, request }, info) => {
    await twoWorkouts(page, request, info)
    await expect(page.locator('.workout-row')).toHaveCount(2)
    const kept = () =>
      page.evaluate(async () => {
        const dbs = await indexedDB.databases()
        const name = dbs.map((d) => d.name ?? '').find((n) => n.startsWith('firestore/'))
        if (!name) return 0
        const db = await new Promise<IDBDatabase>((ok, fail) => {
          const r = indexedDB.open(name)
          r.onsuccess = () => ok(r.result)
          r.onerror = () => fail(r.error)
        })
        const stores = [...db.objectStoreNames].filter((s) => s.startsWith('remoteDocuments'))
        let n = 0
        for (const s of stores) {
          n += await new Promise<number>((ok) => {
            const r = db.transaction(s).objectStore(s).count()
            r.onsuccess = () => ok(r.result)
            r.onerror = () => ok(0)
          })
        }
        db.close()
        return n
      })
    await expect.poll(kept).toBeGreaterThan(0)
    await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
    await expect(page.getByText('Signing out deletes the copy of the workouts kept on this device.')).toBeVisible()
    await signOut(page)
    expect(await kept()).toBe(0)
  })

  test('install: offered only when the browser offers it; then says it is installed', async ({ page, request }, info) => {
    await twoWorkouts(page, request, info)
    await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
    const card = page.locator('section', { has: page.getByRole('heading', { name: 'Install' }) })
    await expect(card).toContainText('This browser does not offer installation right now.')
    // What Chrome sends when the app can be installed.
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
      e.prompt = async () => {}
      e.userChoice = Promise.resolve({ outcome: 'accepted' })
      window.dispatchEvent(e)
    })
    await card.getByRole('button', { name: 'Install WasserLaps' }).click()
    await expect(card).toContainText('Installed on this device.')
  })
})

test.describe('in Hebrew', () => {
  test.use({ locale: 'he-IL' })

  test('the confirmation and the data card, gender-neutral', async ({ page, request }, info) => {
    await twoWorkouts(page, request, info, { hebrew: true })
    await page.goto(`/workouts/${KEY}`)
    await page.getByRole('button', { name: 'מחיקת האימון' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading')).toHaveText('למחוק את האימון מ־15.10.2019, 16:37?')
    await expect(dialog).toContainText('אי אפשר לבטל את המחיקה.')
    await dialog.getByRole('button', { name: 'ביטול' }).click()
    await page.getByRole('navigation').getByRole('link', { name: 'הגדרות' }).click()
    await expect(page.getByText('ייצוא של הכול: 2 אימונים, 6 סטים, 16 בריכות.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'ייצוא ל־CSV' })).toBeEnabled()
  })
})
