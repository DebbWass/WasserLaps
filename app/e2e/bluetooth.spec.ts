import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEVICE_ID, simpleWorkout, sumFile, wrkFile } from '../src/decoder/testFiles'
import { signIn } from './helpers'
import { account, DEVICE, encode, FIRESTORE, OWNER, SEPT_9, seed, userField, type Value } from './seed'

// INC-10: import over Bluetooth on the phone (ADR-028, ADR-029) against a simulated watch
// that answers as the owner's watch did in the probe (TASK-044), and a USB import that
// completes a summary.

test.use({ locale: 'en-US' })

interface FakeWorkoutBle {
  date: number[] // year, month, day, hour, minute, second
  distance: number
  lengths: number
  sets: number
  totalS: number
  restS: number
  kcal: number
}

interface FakeWatch {
  systemId: number[]
  workouts: FakeWorkoutBle[]
  delayMs: number
}

declare global {
  interface Window {
    bleWrites: string[]
  }
}

/** Runs in the page: a navigator.bluetooth with one watch that answers read requests. */
function fakeBluetooth(w: FakeWatch) {
  const hex = (u8: Uint8Array) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join(' ')
  const be = (n: number) => [n >> 8, n & 0xff]
  const time = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, 0]
  const frame = (code: number, data: number[]) => {
    const head = [0xaa, 0x08, code, ...data]
    const out = new Uint8Array(20)
    out.set([...head, head.reduce((a, b) => a ^ b, 0), 0xff])
    return out
  }
  const answer = (code: number, index: number): Uint8Array => {
    const x = w.workouts[index]
    if (code === 0x80) return new Uint8Array([0xaa, 0x00, 0x80, 0xff, ...new Array(16).fill(0)])
    if (code === 0xb1) return frame(code, [...be(70), 0, 20, 0x4d, 30, 0x46, 0x4c, 0x26, 0xac, 0x18])
    if (code === 0x81) return frame(code, [w.workouts.length])
    if (!x) return frame(code, [])
    if (code === 0xb0) return frame(code, [...be(x.date[0]!), x.date[1]!, 0, x.date[2]!, x.date[3]!, x.date[4]!, x.date[5]!])
    if (code === 0x90) return frame(code, [...be(x.distance), 1, ...be(x.lengths), ...be(7), ...be(x.kcal), ...be(x.sets)])
    if (code === 0x91) return frame(code, [...time(x.totalS), ...time(x.restS), 0, 1, 50, 0])
    if (code === 0x92) return frame(code, [...time(x.totalS - x.restS), ...be(x.distance), 1, ...be(7)])
    return frame(code, [0, 0, 0, 0, 0, 0, 1, 0, 0])
  }
  const uuid = (n: number) => `0000${n.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`
  window.bleWrites = []
  const notify = Object.assign(new EventTarget(), {
    uuid: uuid(0xfff4),
    value: undefined as DataView | undefined,
    properties: { notify: true },
    startNotifications: async () => notify,
    stopNotifications: async () => notify,
  })
  const write = {
    uuid: uuid(0xfff5),
    properties: { write: true },
    writeValueWithResponse: async (d: Uint8Array) => {
      window.bleWrites.push(hex(d))
      const reply = answer(d[2]!, d[3] === 0xff ? 0 : (d[3] ?? 0))
      setTimeout(() => {
        notify.value = new DataView(reply.buffer)
        notify.dispatchEvent(new Event('characteristicvaluechanged'))
      }, w.delayMs)
    },
  }
  const finis = { getCharacteristic: async (n: number) => (n === 0xfff4 ? notify : write) }
  const info = {
    getCharacteristic: async () => ({ readValue: async () => new DataView(new Uint8Array(w.systemId).buffer) }),
  }
  const server = { getPrimaryService: async (n: number) => (n === 0x180a ? info : finis) }
  const device = Object.assign(new EventTarget(), {
    id: 'fake-id',
    name: 'FINIS SWIMSENSE',
    gatt: { connected: true, connect: async () => server, disconnect: () => {} },
  })
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => device } })
}

const SYSTEM_ID = [0x12, 0x34, 0, 0, 0, 0x56, 0x78, 0x9a]
const BLE_ID = '123400000056789a'
const sept9: FakeWorkoutBle = { date: [2019, 9, 9, 6, 55, 52], distance: 1240, lengths: 62, sets: 17, totalS: 2181, restS: 810, kcal: 298 }
const dec10: FakeWorkoutBle = { date: [2026, 12, 10, 7, 0, 0], distance: 1000, lengths: 50, sets: 9, totalS: 1800, restS: 600, kcal: 240 }
const dec12: FakeWorkoutBle = { date: [2026, 12, 12, 7, 30, 0], distance: 1500, lengths: 75, sets: 12, totalS: 2700, restS: 900, kcal: 360 }
const epoch = (d: number[]) => Date.UTC(d[0]!, d[1]! - 1, d[2]!, d[3]!, d[4]!, d[5]!) / 1000

async function docAt(request: APIRequestContext, path: string): Promise<Record<string, Record<string, unknown>> | null> {
  const r = await request.get(`${FIRESTORE}/${path}`, { headers: OWNER })
  return r.ok() ? ((await r.json()) as { fields: Record<string, Record<string, unknown>> }).fields : null
}

async function toImport(page: Page) {
  await page.getByRole('navigation').getByRole('link', { name: 'Import' }).click()
}

test.describe('on the phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'Bluetooth import is on the phone')

  test('reads new workouts as summaries, skips known ones, learns the watch, read requests only', async ({ page, request }, info) => {
    test.setTimeout(60_000)
    const { email, uid } = await account(request, info)
    await seed(request, uid, SEPT_9)
    await page.addInitScript(fakeBluetooth, { systemId: SYSTEM_ID, workouts: [sept9, dec10, dec12], delayMs: 10 })
    await signIn(page, email)
    await toImport(page)
    await expect(page.getByText('On the watch: open the Bluetooth menu and press the middle button.')).toBeVisible()
    await expect(page.locator('#watch-folder')).toHaveCount(0)
    await page.getByRole('button', { name: 'Connect to the watch' }).click()

    await expect(page.getByRole('heading', { name: 'Import finished' })).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('.stat').nth(0)).toContainText('2')
    await expect(page.locator('.stat').nth(1)).toContainText('1')
    await expect(page.locator('.stat').nth(2)).toContainText('0')
    await expect(page.getByText('The 2 workouts were saved as summaries. A USB import of them adds their sets and lengths.')).toBeVisible()
    await expect(page.getByText('Watch settings read: 70 kg, age 30.')).toBeVisible()

    // Saved under the watch's own device id, learned from the workout imported by USB.
    for (const d of [dec10, dec12]) {
      const saved = await docAt(request, `users/${uid}/workouts/${DEVICE}_${epoch(d.date)}`)
      expect(saved?.summaryOnly).toEqual({ booleanValue: true })
      expect(saved?.bleId).toEqual({ stringValue: BLE_ID })
    }
    expect(await docAt(request, `users/${uid}/workouts/${DEVICE}_${epoch(dec10.date)}/detail/data`)).toBeNull()
    await expect.poll(() => userField(request, uid, ['bleWatches', BLE_ID])).toBe(DEVICE)
    await expect.poll(() => userField(request, uid, ['watchValues', DEVICE, 'age'])).toBe('30')

    // Only read requests: warm-up, settings, count, dates, and the parts of the 2 new ones.
    const writes = await page.evaluate(() => window.bleWrites)
    expect(writes.every((x) => /^aa 00 (80|b1|81) ff$|^aa 08 (b0|90|91|92|93|94|95) 0[0-2] ff$/.test(x)), writes.join('\n')).toBe(true)
    expect(writes.filter((x) => x.startsWith('aa 08 90'))).toEqual(['aa 08 90 01 ff', 'aa 08 90 02 ff'])

    // The workout shows its summary, marked, with a note instead of sets and lengths.
    await page.getByRole('link', { name: 'To the workout list' }).click()
    await page.getByRole('link', { name: /12\/12\/2026|12\.12\.2026|1,500/ }).first().click()
    await expect(page.locator('.summary-only')).toHaveText('Summary only')
    await expect(page.getByText('This workout was read over Bluetooth. Its sets and lengths appear after a USB import of it on the computer.')).toBeVisible()
    await expect(page.locator('.set-chart')).toHaveCount(0)
  })

  test('Stop ends the reading and keeps what was read', async ({ page, request }, info) => {
    test.setTimeout(60_000)
    const { email } = await account(request, info)
    const many = [0, 1, 2, 3, 4].map((i) => ({ ...dec10, date: [2026, 11, 10 + i, 7, 0, 0] }))
    await page.addInitScript(fakeBluetooth, { systemId: SYSTEM_ID, workouts: many, delayMs: 120 })
    await signIn(page, email)
    await toImport(page)
    await page.getByRole('button', { name: 'Connect to the watch' }).click()
    await expect(page.getByText('Workout 1 of 5')).toBeVisible({ timeout: 20_000 })
    await page.getByRole('button', { name: 'Stop' }).click()
    await expect(page.getByText('Reading stopped. The workouts read are saved, and the next reading goes on from there.')).toBeVisible({ timeout: 20_000 })
    const added = Number(await page.locator('.stat').nth(0).locator('strong').textContent())
    expect(added).toBeGreaterThanOrEqual(1)
    expect(added).toBeLessThan(5)
  })

  test('a browser without Bluetooth says so, in Hebrew too', async ({ page, request }, info) => {
    const { email } = await account(request, info)
    await page.addInitScript(() => Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: undefined }))
    await signIn(page, email)
    await toImport(page)
    await expect(page.getByText('This browser has no Bluetooth. Importing from the phone needs Chrome on Android.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Connect to the watch' })).toHaveCount(0)
  })
})

test.describe('Hebrew', () => {
  test.use({ locale: 'he-IL' })
  test.skip(({ isMobile }) => !isMobile, 'Bluetooth import is on the phone')

  test('the Bluetooth card and its button', async ({ page, request }, info) => {
    const { email } = await account(request, info)
    await page.addInitScript(fakeBluetooth, { systemId: SYSTEM_ID, workouts: [], delayMs: 10 })
    await signIn(page, email)
    await page.getByRole('navigation').getByRole('link', { name: 'ייבוא' }).click()
    await expect(page.getByText('בשעון: לפתוח את תפריט ה־Bluetooth וללחוץ על הכפתור האמצעי.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'התחברות לשעון' })).toBeVisible()
  })
})

test.describe('on the PC', () => {
  test.skip(({ isMobile }) => isMobile, 'importing a folder needs a PC browser')

  test('a USB import completes a summary read over Bluetooth and learns the watch', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    const a = simpleWorkout('00000001', 1568012152)
    // A summary saved over Bluetooth before the watch was known: its own device id and key.
    const fields: Record<string, Value> = {
      ...SEPT_9, deviceId: 'ble-abc', watchWorkoutId: '', poolM: 25, watchStrokeRateAvgS: 0, setsRebuilt: false, warnings: [],
      decoderVersion: 1, importedAt: Date.now(), debugCopy: false, summaryOnly: true, bleId: 'abc',
    }
    const r = await request.patch(`${FIRESTORE}/users/${uid}/workouts/ble-abc_1568012152`, {
      headers: OWNER, data: { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, encode(v)])) },
    })
    expect(r.ok(), await r.text()).toBe(true)

    await signIn(page, email)
    await toImport(page)
    const root = join(test.info().outputDir, 'watch')
    rmSync(root, { recursive: true, force: true })
    mkdirSync(join(root, 'WORKOUTS'), { recursive: true })
    writeFileSync(join(root, 'WORKOUTS', '00000001.WRK'), wrkFile(a))
    writeFileSync(join(root, 'WORKOUTS', 'WORKOUTS.SUM'), sumFile([a]))
    await page.locator('#watch-folder').setInputFiles(root)

    await expect(page.getByText('1 workout saved as a Bluetooth summary was completed with its sets and lengths.')).toBeVisible()
    expect(await docAt(request, `users/${uid}/workouts/ble-abc_1568012152`)).toBeNull()
    const full = await docAt(request, `users/${uid}/workouts/${DEVICE_ID}_1568012152`)
    expect(full).not.toBeNull()
    expect(full?.summaryOnly).toBeUndefined()
    expect(await docAt(request, `users/${uid}/workouts/${DEVICE_ID}_1568012152/detail/data`)).not.toBeNull()
    await expect.poll(() => userField(request, uid, ['bleWatches', 'abc'])).toBe(DEVICE_ID)
  })
})
