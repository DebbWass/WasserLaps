import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { configFile, DEVICE_ID, simpleWorkout, sumFile, wrkFile } from '../src/decoder/testFiles'
import { signIn } from './helpers'
import { account, DEVICE, encode, FIRESTORE, OWNER, patchUser, seed, SEPT_9, userField, type Value } from './seed'

// INC-9 part 2 (CR-005, ADR-027): the watch's settings read at every import, the "From the
// watch" card on the profile, the weight card on Progress, and the age and two-watches
// reminders with their switches. Watch folders and values are made up here.

test.use({ locale: 'en-US' })

const OTHER = 'b0b1b2b3b4b5b6b7b8b9bab0'
const DAY = 86_400_000

async function points(request: APIRequestContext, uid: string) {
  const r = await request.get(`${FIRESTORE}/users/${uid}/weights?pageSize=300`, { headers: OWNER })
  return ((await r.json()) as { documents?: { fields: Record<string, { integerValue?: string; stringValue?: string }> }[] }).documents ?? []
}

async function addPoint(request: APIRequestContext, uid: string, at: number, weight: number) {
  const fields: Record<string, Value> = { at, weight, weightUnit: 'kg', weightKg: weight, age: 43, sex: 'female', deviceId: DEVICE }
  const r = await request.patch(`${FIRESTORE}/users/${uid}/weights/${at}`, {
    headers: OWNER,
    data: { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, encode(v)])) },
  })
  expect(r.ok(), await r.text()).toBe(true)
}

const values = (o: Record<string, Value> = {}): Record<string, Value> => ({
  weight: 72, weightUnit: 'kg', age: 43, sex: 'female', wrist: 'right', readAt: Date.now() - DAY, ...o,
})

/** A watch drive: WORKOUTS/ with one workout, and WCONFIG.BIN and LOG.TXT beside it. */
function drive(name: string, config: Uint8Array): string {
  const root = join(test.info().outputDir, name)
  rmSync(root, { recursive: true, force: true })
  mkdirSync(join(root, 'WORKOUTS'), { recursive: true })
  const a = simpleWorkout('00000001', 1568012152)
  writeFileSync(join(root, 'WORKOUTS', '00000001.WRK'), wrkFile(a))
  writeFileSync(join(root, 'WORKOUTS', 'WORKOUTS.SUM'), sumFile([a]))
  writeFileSync(join(root, 'LOG.TXT'), 'log\n')
  writeFileSync(join(root, 'WCONFIG.BIN'), config)
  return root
}

async function toImport(page: Page) {
  await page.getByRole('navigation').getByRole('link', { name: 'Import' }).click()
}

test.describe('import on the PC', () => {
  test.skip(({ isMobile }) => isMobile, 'importing needs a PC browser')

  test('reads the watch settings, starts the weight tracking and shows them on the profile', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    await patchUser(request, uid, { profile: { birthDate: '1983-04-17' }, reminders: { birthdayDone: 2099 } })
    await signIn(page, email)
    await toImport(page)
    const root = drive('drive', configFile())
    await page.locator('#watch-folder').setInputFiles(root)
    await expect(page.locator('.watch-read')).toHaveText('Watch settings read: 72 kg, age 43. The weight was added to the tracking.')
    await expect.poll(async () => (await points(request, uid)).length).toBe(1)
    const p = (await points(request, uid))[0]!.fields
    expect([p.weight?.integerValue, p.weightUnit?.stringValue, p.deviceId?.stringValue]).toEqual(['72', 'kg', DEVICE_ID])

    // The same drive again within the month: read, but no new point.
    await page.getByText('Import another watch').click()
    await page.locator('#watch-folder').setInputFiles(root)
    await expect(page.getByText('No new workouts')).toBeVisible()
    await expect(page.locator('.watch-read')).toHaveText('Watch settings read: 72 kg, age 43.')
    expect(await points(request, uid)).toHaveLength(1)

    // A new weight on the watch: a point at once.
    await page.getByText('Choose again').click()
    await page.locator('#watch-folder').setInputFiles(drive('lighter', configFile({ weight: 70 })))
    await expect(page.locator('.watch-read')).toHaveText('Watch settings read: 70 kg, age 43. The weight was added to the tracking.')
    await expect.poll(async () => (await points(request, uid)).length).toBe(2)

    await page.goto('/settings/profile')
    const card = page.locator('section.watch-values')
    await expect(card).toContainText('Weight70 kg')
    await expect(card).toContainText('Age on the watch43')
    await expect(card).toContainText('SexFemale')
    await expect(card).toContainText('WristRight')
    await expect(card.getByRole('status')).toHaveCount(0) // 43 by the birth date too
    await expect(card).toContainText(`From the watch "Watch …${DEVICE_ID.slice(-4)}"`)

    await page.getByRole('navigation').getByRole('link', { name: 'Progress' }).click()
    const weight = page.getByRole('region', { name: 'Weight' })
    await expect(weight.locator('.headline')).toHaveText('70 kg')
    await expect(weight).toContainText('Down 2 kg since')
    await expect(weight.getByRole('img')).toHaveAttribute('aria-label', /^Weight: 2 points from/)
  })

  test('a settings file that cannot be read: the workouts are saved and the report says so', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    await signIn(page, email)
    await toImport(page)
    await page.locator('#watch-folder').setInputFiles(drive('broken', new Uint8Array(20)))
    await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible()
    await expect(page.locator('.watch-unreadable')).toHaveText("The watch's settings (WCONFIG.BIN) could not be read. The workouts were saved as usual.")
    await expect(page.locator('.watch-read')).toHaveCount(0)
    expect(await points(request, uid)).toHaveLength(0)
  })

  test('the WORKOUTS folder itself with nothing new: only the settings note', async ({ page, request }, info) => {
    const { email } = await account(request, info)
    await signIn(page, email)
    await toImport(page)
    const root = drive('inner', configFile())
    await page.locator('#watch-folder').setInputFiles(root)
    await expect(page.locator('.watch-read')).toBeVisible()
    await page.getByText('Import another watch').click()
    await page.locator('#watch-folder').setInputFiles(join(root, 'WORKOUTS'))
    await expect(page.getByText('No new workouts')).toBeVisible()
    await expect(page.locator('.log-outside')).toHaveText(
      "The WORKOUTS folder was chosen, so the watch's settings (weight and age) beside it were not read. Next time, choose the watch's drive itself.",
    )
  })
})

test('before any read, the profile says where the values come from', async ({ page, request }, info) => {
  const { email } = await account(request, info)
  await signIn(page, email)
  await page.goto('/settings/profile')
  await expect(page.locator('section.watch-values')).toContainText("Weight, sex and wrist show here after the next import, when the watch's drive itself is chosen.")
})

test('age reminder: shown when the watch age differs; Done until the next import; the profile warns', async ({ page, request }, info) => {
  const { email, uid } = await account(request, info)
  const readAt = Date.now() - DAY
  await patchUser(request, uid, {
    profile: { birthDate: '1983-04-17' },
    reminders: { birthdayDone: 2099, weightMonth: '2999-01' },
    watchValues: { [DEVICE]: values({ age: 42, readAt }) },
  })
  await seed(request, uid, SEPT_9)
  await signIn(page, email)
  const card = page.locator('.reminder', { has: page.getByRole('heading', { name: 'The age on the watch is out of date' }) })
  const age = new Date().getFullYear() - 1983 - (new Date() < new Date(new Date().getFullYear(), 3, 17) ? 1 : 0)
  await expect(card).toContainText(`The watch is set to age 42, and by the birth date it is ${age}. Update the watch.`)

  await page.goto('/settings/profile')
  await expect(page.locator('section.watch-values').getByRole('status')).toHaveText(`By the birth date the age is ${age}. Update the age on the watch.`)

  await page.getByRole('navigation').getByRole('link', { name: 'Workouts' }).click()
  await card.getByRole('button', { name: 'Done' }).click()
  await expect(card).toHaveCount(0)
  await expect.poll(() => userField(request, uid, ['reminders', 'ageDone'])).toBe(String(readAt))
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Workouts' })).toBeVisible()
  await expect(page.locator('.workout-row')).toHaveCount(1)
  await expect(card).toHaveCount(0)

  // A later import that still reads 42 brings it back.
  await patchUser(request, uid, { watchValues: { [DEVICE]: values({ age: 42, readAt: Date.now() }) } })
  await expect(card).toBeVisible()
})

test('two watches set differently: the reminder names the other watch; Later for today; switches turn both off', async ({ page, request }, info) => {
  const { email, uid } = await account(request, info)
  await patchUser(request, uid, {
    settings: { watchNames: { [OTHER]: 'Spare' } },
    reminders: { weightMonth: '2999-01' },
    watchValues: { [DEVICE]: values({ readAt: Date.now() - DAY }), [OTHER]: values({ weight: 75, wrist: 'left', readAt: Date.now() - 2 * DAY }) },
  })
  await seed(request, uid, SEPT_9)
  await signIn(page, email)
  const card = page.locator('.reminder', { has: page.getByRole('heading', { name: 'The watches are set differently' }) })
  await expect(card).toContainText('The watch "Spare" is set to weight 75 kg, wrist: Left, and the watch imported last to weight 72 kg, wrist: Right. Update it too.')
  await card.getByRole('button', { name: 'Later' }).click()
  await expect(card).toHaveCount(0)
  // Wait for the write to reach the server, or it could land after the patch below.
  await expect.poll(() => userField(request, uid, ['reminders', 'watchesLater'])).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  await page.reload()
  await expect(page.locator('.workout-row')).toHaveCount(1)
  await expect(card).toHaveCount(0)

  await patchUser(request, uid, { reminders: { watchesLater: '2000-01-01' } })
  await expect(card).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('switch', { name: 'The two watches are set differently' }).uncheck()
  await page.getByRole('switch', { name: 'Age on the watch differs from the birth date' }).uncheck()
  await page.getByRole('navigation').getByRole('link', { name: 'Workouts' }).click()
  await expect(page.locator('.workout-row')).toHaveCount(1)
  await expect(page.locator('.reminder')).toHaveCount(0)
})

test('Progress: the weight card follows the period; one point shows the value only', async ({ page, request }, info) => {
  const { email, uid } = await account(request, info)
  await seed(request, uid, SEPT_9)
  const now = Date.now()
  await addPoint(request, uid, now - 400 * DAY, 80)
  await addPoint(request, uid, now - 60 * DAY, 73)
  await addPoint(request, uid, now - DAY, 73)
  await signIn(page, email)
  await page.getByRole('navigation').getByRole('link', { name: 'Progress' }).click()
  const weight = page.getByRole('region', { name: 'Weight' })
  await expect(weight.locator('.headline')).toHaveText('73 kg')
  await expect(weight).toContainText('Down 7 kg since')
  await page.getByRole('button', { name: '3 months' }).click()
  await expect(weight).toContainText('No change since')
  await expect(weight.getByRole('img')).toHaveAttribute('aria-label', /^Weight: 2 points/)
})

test.describe('in Hebrew', () => {
  test.use({ locale: 'he-IL' })

  test('the profile card and the age reminder, gender-neutral', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    await patchUser(request, uid, {
      profile: { birthDate: '1983-04-17' },
      reminders: { birthdayDone: 2099, weightMonth: '2999-01' },
      watchValues: { [DEVICE]: values({ age: 30 }) },
    })
    await seed(request, uid, SEPT_9)
    await signIn(page, email, undefined, /^כניסה$/)
    await expect(page.getByRole('heading', { name: 'הגיל בשעון לא מעודכן' })).toBeVisible()
    await page.goto('/settings/profile')
    const card = page.locator('section.watch-values')
    await expect(card.getByRole('heading')).toHaveText('מהשעון')
    await expect(card).toContainText('72 ק״ג')
    await expect(card).toContainText('נקבה')
    await expect(card).toContainText('ימין')
  })
})
