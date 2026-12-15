import { deflateSync } from 'node:zlib'
import { expect, test, type APIRequestContext } from '@playwright/test'
import { signIn } from './helpers'
import { account, encode, FIRESTORE, OWNER, type Value } from './seed'

// INC-9 part 1 (CR-005, ADR-025): the profile (name, photo or avatar, birth date, age) and
// the reminders shown at the top of the workout list, with their switches in Settings.

test.use({ locale: 'en-US' })

const pad = (n: number) => String(n).padStart(2, '0')
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const now = new Date()
const TODAY = day(now)
const YESTERDAY = day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
const THIS_MONTH = TODAY.slice(0, 7)
const LAST_MONTH = day(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7)
/** Born on this day 43 years ago: today is the birthday. */
const BIRTHDAY_TODAY = `${now.getFullYear() - 43}${TODAY.slice(4)}`

/** Sets fields of users/{uid} without touching the others (rules bypassed, as the app would write them). */
async function patchUser(request: APIRequestContext, uid: string, fields: Record<string, Value>) {
  const paths = (o: Record<string, Value>, prefix = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' && !Array.isArray(v) ? paths(v as Record<string, Value>, `${prefix}${k}.`) : [`${prefix}${k}`],
    )
  const mask = paths(fields).map((p) => `updateMask.fieldPaths=${encodeURIComponent(p)}`).join('&')
  const data = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, encode(v)])) }
  const r = await request.patch(`${FIRESTORE}/users/${uid}?${mask}`, { headers: OWNER, data })
  expect(r.ok(), await r.text()).toBe(true)
}

async function userField(request: APIRequestContext, uid: string, path: string[]): Promise<unknown> {
  const r = await request.get(`${FIRESTORE}/users/${uid}`, { headers: OWNER })
  if (!r.ok()) return undefined
  let v: unknown = (await r.json()) as unknown
  v = (v as { fields?: unknown }).fields
  for (const p of path) {
    const f = (v as Record<string, Record<string, unknown>> | undefined)?.[p]
    if (!f) return undefined
    v = f.mapValue ? (f.mapValue as { fields?: unknown }).fields : (f.stringValue ?? f.integerValue ?? f.booleanValue)
  }
  return v
}

/** A small PNG made here (24 × 16, three colour bands), so the test needs no picture file. */
function png(width = 24, height = 16): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (b: Buffer) => {
    let c = 0xffffffff
    for (const x of b) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc(td))
    return Buffer.concat([len, td, sum])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr.set([8, 2, 0, 0, 0], 8) // 8-bit RGB
  const rows: number[] = []
  for (let y = 0; y < height; y++) {
    rows.push(0)
    for (let x = 0; x < width; x++) rows.push(...(x < width / 3 ? [220, 40, 40] : x < (2 * width) / 3 ? [40, 180, 80] : [30, 90, 220]))
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.from(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
const PNG = png()

test('name and birth date are saved at once, with the age', async ({ page, browser, request }, info) => {
  const { email, uid } = await account(request, info)
  await signIn(page, email)
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
  const entry = page.getByRole('link', { name: /Add a name, a photo and a birth date/ })
  await expect(entry).toBeVisible()
  await entry.click()
  await expect(page).toHaveURL(/\/settings\/profile$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible()
  // Settings stays the current item in the navigation: Profile sits under it.
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Settings' })).toHaveClass(/active/)

  await page.getByLabel('Name').fill('  Dana  ')
  await page.getByLabel('Birth date').fill('2999-01-01')
  await expect(page.getByRole('alert')).toHaveText('This date is in the future. Check it.')
  await page.getByLabel('Birth date').fill(BIRTHDAY_TODAY)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('Age: 43')).toBeVisible()
  await expect(page.getByLabel('Name')).toHaveValue('Dana') // trimmed when the field is left
  await expect.poll(() => userField(request, uid, ['profile', 'name'])).toBe('Dana')
  await expect.poll(() => userField(request, uid, ['profile', 'birthDate'])).toBe(BIRTHDAY_TODAY)

  // Back in Settings, the entry shows the name and the first letter.
  await page.getByRole('link', { name: 'Settings' }).first().click()
  await expect(page.getByRole('link', { name: /Dana/ })).toBeVisible()
  await expect(page.locator('.profile-entry .profile-picture')).toHaveText('D')

  // Another device sees the same.
  const other = await browser.newContext({ locale: 'en-US', baseURL: info.project.use.baseURL })
  const phone = await other.newPage()
  await signIn(phone, email)
  await phone.goto('/settings/profile')
  await expect(phone.getByLabel('Name')).toHaveValue('Dana')
  await expect(phone.getByLabel('Birth date')).toHaveValue(BIRTHDAY_TODAY)
  await other.close()
})

test('a photo from the device, an avatar, or the first letter', async ({ page, request }, info) => {
  const { email, uid } = await account(request, info)
  await signIn(page, email)
  await page.goto('/settings/profile')
  await page.getByLabel('Name').fill('Dana')
  await page.getByLabel('Name').blur()

  await page.getByRole('button', { name: 'Change photo' }).click()
  await page.getByLabel('Choose a picture from the device').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG })
  const picture = page.locator('.profile-photo img.profile-picture')
  await expect(picture).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  expect(await picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([192, 192])
  await expect.poll(async () => String(await userField(request, uid, ['profile', 'photo'])).slice(0, 23)).toBe('data:image/jpeg;base64,')
  expect(String(await userField(request, uid, ['profile', 'photo'])).length).toBeLessThan(60_000)

  // A file that is not a picture: said so, and the photo stays.
  await page.getByRole('button', { name: 'Change photo' }).click()
  await page.getByLabel('Choose a picture from the device').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') })
  await expect(page.getByRole('alert')).toHaveText('The picture could not be read. Try another one.')
  await expect(picture).toBeVisible()

  await page.getByRole('button', { name: 'Fish' }).click()
  await expect(picture).toHaveCount(0)
  await expect.poll(() => userField(request, uid, ['profile', 'photo'])).toBe('avatar:fish')
  await page.getByRole('button', { name: 'Change photo' }).click()
  await expect(page.getByRole('button', { name: 'Fish' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Remove the photo' }).click()
  await expect(page.locator('.profile-photo .profile-picture')).toHaveText('D')
  await expect.poll(() => userField(request, uid, ['profile', 'photo'])).toBe('')
})

test('birthday reminder: on the day, "Later" for today, "Done" for the year', async ({ page, request }, info) => {
  const { email, uid } = await account(request, info)
  await patchUser(request, uid, { profile: { name: 'Dana', birthDate: BIRTHDAY_TODAY }, reminders: { weightMonth: THIS_MONTH } })
  await signIn(page, email)
  const card = page.locator('.reminder', { has: page.getByRole('heading', { name: 'Happy birthday!' }) })
  await expect(card).toContainText('Update the age on the watch to 43.')

  await card.getByRole('button', { name: 'Later' }).click()
  await expect(card).toHaveCount(0)
  // Wait for the write to reach the server, or it could land after the patch below.
  await expect.poll(() => userField(request, uid, ['reminders', 'birthdayLater'])).toBe(TODAY)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Workouts' })).toBeVisible()
  await expect(card).toHaveCount(0)

  // Another day: back again, until it is marked done.
  await patchUser(request, uid, { reminders: { birthdayLater: YESTERDAY } })
  await page.reload()
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Done' }).click()
  await expect(card).toHaveCount(0)
  await expect.poll(() => userField(request, uid, ['reminders', 'birthdayDone'])).toBe(String(now.getFullYear()))
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Workouts' })).toBeVisible()
  await expect(card).toHaveCount(0)
})

test('a birth date given after this year\'s birthday is not greeted', async ({ page, request }, info) => {
  const { email } = await account(request, info)
  await signIn(page, email)
  await page.goto('/settings/profile')
  await page.getByLabel('Birth date').fill(`${now.getFullYear() - 30}-${YESTERDAY.slice(5)}`)
  await expect(page.getByText('Age: 30')).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: 'Workouts' }).click()
  await expect(page.locator('.empty')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Happy birthday!' })).toHaveCount(0)
})

test('monthly weight question: starts counting, then asks once a month', async ({ page, request }, info) => {
  const { email, uid } = await account(request, info)
  await signIn(page, email)
  // The first opening only starts the count.
  await expect.poll(() => userField(request, uid, ['reminders', 'weightMonth'])).toBe(THIS_MONTH)
  await expect(page.getByRole('heading', { name: 'Has your weight changed?' })).toHaveCount(0)

  await patchUser(request, uid, { reminders: { weightMonth: LAST_MONTH } })
  await page.reload()
  const card = page.locator('.reminder', { has: page.getByRole('heading', { name: 'Has your weight changed?' }) })
  await expect(card).toContainText('If so, update it on the watch.')
  await card.getByRole('button', { name: 'Got it' }).click()
  await expect(card).toHaveCount(0)
  await expect.poll(() => userField(request, uid, ['reminders', 'weightMonth'])).toBe(THIS_MONTH)
})

test('switches in Settings turn each reminder off', async ({ page, request }, info) => {
  const { email, uid } = await account(request, info)
  await patchUser(request, uid, { profile: { birthDate: BIRTHDAY_TODAY }, reminders: { weightMonth: LAST_MONTH } })
  await signIn(page, email)
  await expect(page.locator('.reminder')).toHaveCount(2)

  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
  const weight = page.getByRole('switch', { name: 'Monthly question about weight' })
  const birthday = page.getByRole('switch', { name: 'Birthday: update the age on the watch' })
  await expect(weight).toBeChecked()
  await weight.uncheck()
  await page.getByRole('navigation').getByRole('link', { name: 'Workouts' }).click()
  await expect(page.locator('.reminder')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Happy birthday!' })).toBeVisible()

  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
  await birthday.uncheck()
  await expect.poll(() => userField(request, uid, ['settings', 'reminders', 'birthday'])).toBe(false)
  await page.reload()
  await expect(weight).not.toBeChecked()
  await expect(birthday).not.toBeChecked()
  await page.getByRole('navigation').getByRole('link', { name: 'Workouts' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Workouts' })).toBeVisible()
  await expect(page.locator('.reminder')).toHaveCount(0)
})

test.describe('in Hebrew', () => {
  test.use({ locale: 'he-IL' })

  test('the birthday greeting and the profile screen', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    await patchUser(request, uid, { profile: { name: 'דנה', birthDate: BIRTHDAY_TODAY }, reminders: { weightMonth: THIS_MONTH } })
    await signIn(page, email)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('heading', { name: 'יום הולדת שמח!' })).toBeVisible()
    await expect(page.getByText('הופ הופ טרללה, גדלנו בשנה. כדאי לעדכן את הגיל בשעון ל־43.')).toBeVisible()
    await page.getByRole('navigation').getByRole('link', { name: 'הגדרות' }).click()
    await page.getByRole('link', { name: /דנה/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'פרופיל' })).toBeVisible()
    await expect(page.getByLabel('שם')).toHaveValue('דנה')
    await expect(page.getByText('גיל: 43')).toBeVisible()
    await expect(page.locator('.profile-photo .profile-picture')).toHaveText('ד')
  })
})
