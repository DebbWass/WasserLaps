import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEVICE_ID, simpleWorkout, sumFile, wrkFile } from '../src/decoder/testFiles'
import { createUser, PASSWORD, signIn, uniqueEmail } from './helpers'

// INC-3: import from the watch (REQ-001..003, REQ-013, REQ-018; AC-001, AC-004, AC-011),
// screen as in the SC-04 wireframe (ADR-018). Watch folders are made up here from
// synthetic files; the owner's real folders are used only where they exist on this computer.

test.use({ locale: 'en-US' })

const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-wasserlaps/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' } // the emulator's admin token, rules bypassed

async function uidOf(request: APIRequestContext, email: string): Promise<string> {
  const r = await request.post('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', {
    data: { email, password: PASSWORD, returnSecureToken: true },
  })
  return ((await r.json()) as { localId: string }).localId
}

async function list(request: APIRequestContext, path: string): Promise<{ name: string; fields: Record<string, Record<string, unknown>> }[]> {
  const r = await request.get(`${FIRESTORE}/${path}?pageSize=300`, { headers: OWNER })
  return ((await r.json()) as { documents?: [] }).documents ?? []
}

/** Writes a watch folder and returns its path: watch files in WORKOUTS/, others (LOG.TXT) beside it. */
function watchFolder(name: string, files: Record<string, Uint8Array>): string {
  const root = join(test.info().outputDir, name)
  rmSync(root, { recursive: true, force: true })
  mkdirSync(join(root, 'WORKOUTS'), { recursive: true })
  for (const [f, bytes] of Object.entries(files)) writeFileSync(join(root, /\.(WRK|SUM|REG|RAW)$/i.test(f) ? join('WORKOUTS', f) : f), bytes)
  return root
}

async function start(page: Page, request: APIRequestContext, info: { project: { name: string } } & Parameters<typeof uniqueEmail>[0]) {
  const email = uniqueEmail(info)
  await createUser(request, email)
  await signIn(page, email)
  await page.getByRole('navigation').getByRole('link', { name: 'Import' }).click()
  return { email, uid: await uidOf(request, email) }
}

const pick = (page: Page, dir: string) => page.locator('#watch-folder').setInputFiles(dir)

test.describe('on the PC', () => {
  test.skip(({ isMobile }) => isMobile, 'importing needs a PC browser')

  test('imports only new workouts, keeps debug copies, reports damaged files by name', async ({ page, request }, info) => {
    test.setTimeout(60_000) // three imports in one test
    const { uid } = await start(page, request, info)
    await expect(page.getByText('Connect the watch to the computer with its USB cable.')).toBeVisible()

    const a = simpleWorkout('00000001', 1568012152)
    const b = simpleWorkout('00000002', 1568098552)
    const first = watchFolder('first', { '00000001.WRK': wrkFile(a), '00000002.WRK': wrkFile(b), 'WORKOUTS.SUM': sumFile([a, b]), 'LOG.TXT': new TextEncoder().encode('log\n'), '00000001.RAW': new Uint8Array(1000) })
    await pick(page, first)
    await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible()
    await expect(page.locator('.stat').nth(0)).toContainText('2')
    await expect(page.locator('.stat').nth(1)).toContainText('0')

    const saved = await list(request, `users/${uid}/workouts`)
    expect(saved.map((d) => d.name.split('/').pop()).sort()).toEqual([`${DEVICE_ID}_1568012152`, `${DEVICE_ID}_1568098552`])
    expect(saved[0]!.fields.debugCopy).toEqual({ booleanValue: true })
    const wrk = await request.get(`${FIRESTORE}/users/${uid}/workouts/${DEVICE_ID}_1568012152/debug/wrk`, { headers: OWNER })
    expect(((await wrk.json()) as { fields: { name: { stringValue: string } } }).fields.name.stringValue).toBe('00000001.WRK')
    const detail = await request.get(`${FIRESTORE}/users/${uid}/workouts/${DEVICE_ID}_1568012152/detail/data`, { headers: OWNER })
    expect(detail.ok()).toBe(true)
    const imports = await list(request, `users/${uid}/imports`)
    expect(imports).toHaveLength(1)
    expect(Object.keys((imports[0]!.fields.files as { mapValue: { fields: object } }).mapValue.fields).sort()).toEqual(['LOG.TXT', 'WORKOUTS.SUM'])
    await expect(page.locator('.log-outside')).toHaveCount(0)

    // The same folder again: nothing new, nothing overwritten.
    await page.getByText('Import another watch').click()
    await pick(page, first)
    await expect(page.getByText('No new workouts')).toBeVisible()
    await expect(page.getByText('All 2 workouts on the watch were already imported.')).toBeVisible()

    // A later visit: one new workout and one damaged file.
    const c = simpleWorkout('00000003', 1568184952)
    const cut = wrkFile(simpleWorkout('00000004', 1568271352)).slice(0, 70)
    const later = watchFolder('later', { '00000001.WRK': wrkFile(a), '00000002.WRK': wrkFile(b), '00000003.WRK': wrkFile(c), '00000004.WRK': cut })
    await page.getByText('Choose again').click()
    await pick(page, later)
    await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible()
    await expect(page.locator('.stat').nth(0)).toContainText('1')
    await expect(page.locator('.stat').nth(1)).toContainText('2')
    await expect(page.locator('.stat').nth(2)).toContainText('1')
    await expect(page.getByText('00000004.WRK')).toBeVisible()
    await expect(page.getByText('The other workouts were imported as usual.')).toBeVisible()
    expect(await list(request, `users/${uid}/workouts`)).toHaveLength(3)
  })

  test('choosing the WORKOUTS folder itself imports and says the log and settings were not read (BUG-002, ADR-027)', async ({ page, request }, info) => {
    const { uid } = await start(page, request, info)
    const a = simpleWorkout('00000001', 1568012152)
    const root = watchFolder('inner', { '00000001.WRK': wrkFile(a), 'WORKOUTS.SUM': sumFile([a]), 'LOG.TXT': new TextEncoder().encode('log\n') })
    await pick(page, join(root, 'WORKOUTS'))
    await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible()
    await expect(page.locator('.stat').nth(0)).toContainText('1')
    await expect(page.locator('.log-outside')).toHaveText(
      "The WORKOUTS folder was chosen, so the watch's log (LOG.TXT) and settings (weight and age) beside it were not read. The workouts were saved as usual. Next time, choose the watch's drive itself.",
    )
    const imports = await list(request, `users/${uid}/imports`)
    expect(Object.keys((imports[0]!.fields.files as { mapValue: { fields: object } }).mapValue.fields)).toEqual(['WORKOUTS.SUM'])
  })

  test('a folder that is not the watch is named as such', async ({ page, request }, info) => {
    await start(page, request, info)
    const photos = watchFolder('photos', {})
    rmSync(join(photos, 'WORKOUTS'), { recursive: true })
    writeFileSync(join(photos, 'IMG_0001.JPG'), new Uint8Array(10))
    await pick(page, photos)
    await expect(page.getByRole('alert')).toContainText('This is not the watch folder')
    await expect(page.getByText('Choose again')).toBeVisible()
  })

  test('a new watch joins Settings › Watches and can be named', async ({ page, request }, info) => {
    await start(page, request, info)
    await pick(page, watchFolder('w', { '00000001.WRK': wrkFile(simpleWorkout()) }))
    await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible()
    await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
    const name = page.getByLabel(`Name for watch …${DEVICE_ID.slice(-4)}`)
    await expect(name).toHaveAttribute('placeholder', `Watch …${DEVICE_ID.slice(-4)}`)
    await name.fill('Pool watch')
    await name.blur()
    await page.reload()
    await expect(page.getByLabel(`Name for watch …${DEVICE_ID.slice(-4)}`)).toHaveValue('Pool watch')
  })

  test('a deleted workout is not imported again, unless asked for (ADR-022)', async ({ page, request }, info) => {
    const { uid } = await start(page, request, info)
    const dir = watchFolder('again', { '00000001.WRK': wrkFile(simpleWorkout()) })
    await pick(page, dir)
    await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible()
    const key = `${DEVICE_ID}_1568012152`
    await page.goto(`/workouts/${key}`)
    await page.getByRole('button', { name: 'Delete workout' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page.getByRole('status')).toContainText('was deleted')

    await page.getByRole('navigation').getByRole('link', { name: 'Import' }).click()
    await pick(page, dir)
    await expect(page.getByRole('heading', { name: 'No new workouts' })).toBeVisible()
    await expect(page.getByText('1 workout deleted earlier was not imported again:')).toBeVisible()
    await expect(page.locator('.deleted-before')).toContainText('09/09/2019 · 06:55')
    expect(await list(request, `users/${uid}/workouts`)).toHaveLength(0)

    await page.getByRole('button', { name: 'Import it anyway' }).click()
    await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible()
    await expect(page.locator('.stat').nth(0)).toContainText('1')
    expect(await list(request, `users/${uid}/workouts`)).toHaveLength(1)
    expect(await list(request, `users/${uid}/deleted`)).toHaveLength(0)
  })

  test('debug copies older than 3 months are deleted when the app opens; workouts stay', async ({ page, request }, info) => {
    const { uid } = await start(page, request, info)
    await pick(page, watchFolder('old', { '00000001.WRK': wrkFile(simpleWorkout()) }))
    await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible()
    const key = `${DEVICE_ID}_1568012152`
    // Make that import four months old.
    const old = String(Date.now() - 124 * 24 * 3600 * 1000)
    await request.patch(`${FIRESTORE}/users/${uid}/workouts/${key}?updateMask.fieldPaths=importedAt`, { headers: OWNER, data: { fields: { importedAt: { integerValue: old } } } })
    const [imp] = await list(request, `users/${uid}/imports`)
    await request.patch(`${imp!.name.replace(/^.*?documents\//, `${FIRESTORE}/`)}?updateMask.fieldPaths=importedAt`, { headers: OWNER, data: { fields: { importedAt: { integerValue: old } } } })

    await page.reload()
    await expect.poll(async () => (await list(request, `users/${uid}/imports`)).length).toBe(0)
    await expect.poll(async () => (await request.get(`${FIRESTORE}/users/${uid}/workouts/${key}/debug/wrk`, { headers: OWNER })).status()).toBe(404)
    const [w] = await list(request, `users/${uid}/workouts`)
    expect(w!.fields.debugCopy).toEqual({ booleanValue: false })
    expect(w!.fields.distanceM).toBeDefined()
  })

  // The owner's own watches, only where their files are on this computer (never committed).
  // Sends tens of MB into the browser, so it runs alone: `npm run test:e2e:real`.
  const real = process.env.SWIMWATCH_WATCH_DIR
  test('the owner\'s real watch folders import completely, then nothing is new', async ({ page, request }, info) => {
    test.skip(!real || !existsSync(real), 'needs SWIMWATCH_WATCH_DIR')
    test.setTimeout(120_000)
    const { uid } = await start(page, request, info)
    let total = 0
    for (const watch of readdirSync(real!).sort()) {
      const dir = join(real!, watch)
      const wrks = readdirSync(join(dir, 'WORKOUTS')).filter((f) => /\.WRK$/i.test(f)).length
      total += wrks
      if (total > wrks) await page.getByText('Import another watch').click()
      await pick(page, dir)
      await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible({ timeout: 60_000 })
      await expect(page.locator('.stat').nth(0)).toContainText(String(wrks))
      await expect(page.locator('.stat').nth(2)).toContainText('0')
    }
    expect(await list(request, `users/${uid}/workouts`)).toHaveLength(total)
    await page.getByText('Import another watch').click()
    await pick(page, join(real!, readdirSync(real!).sort()[0]!))
    await expect(page.getByText('No new workouts')).toBeVisible({ timeout: 60_000 })

    // AC-004: the six medley sets of 15.10.2019 show butterfly, backstroke, breaststroke,
    // freestyle in the chart (where the second watch's folder is here).
    await page.goto('/')
    await expect(page.locator('.workout-row')).toHaveCount(total)
    const oct15 = page.locator('.workout-row', { hasText: '15/10/2019' })
    if (await oct15.count()) {
      await oct15.click()
      await expect(page.locator('.set-list li')).toHaveCount(24)
      const bars = await page.locator('.set-chart rect.bar').evaluateAll((els) => els.map((e) => [Number(e.getAttribute('data-set')), e.getAttribute('data-stroke')] as const))
      for (let n = 11; n <= 16; n++) expect(bars.filter(([set]) => set === n).map(([, stroke]) => stroke), `set ${n}`).toEqual(['fly', 'back', 'breast', 'free'])
    }
  })
})

test('on the phone the screen says importing is done on a computer', async ({ page, request, isMobile }, info) => {
  test.skip(!isMobile, 'phone only')
  await start(page, request, info)
  await expect(page.getByText('Importing is done on a computer, in Chrome or Edge, with the watch connected by its cable.')).toBeVisible()
  await expect(page.locator('#watch-folder')).toHaveCount(0)
})
