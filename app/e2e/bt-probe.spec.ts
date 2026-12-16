import { expect, test } from '@playwright/test'

// The Bluetooth probe page (spike) against a fake watch: the order of commands, read
// commands only, the log, and a browser without Bluetooth.

declare global {
  interface Window { writes: string[] }
}

function fakeWatch(count: number) {
  const hex = (u8: Uint8Array) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join(' ')
  const uuid = (n: number) => `0000${n.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`
  window.writes = []
  let listener: ((e: { target: { value: DataView } }) => void) | null = null
  const notify = {
    uuid: uuid(0xfff4),
    properties: { notify: true },
    addEventListener: (_: string, f: typeof listener) => { listener = f },
    startNotifications: async () => notify,
    stopNotifications: async () => notify,
  }
  const reply = (data: Uint8Array) => {
    const code = data[2] ?? 0
    const body = code === 0x81 ? [0xaa, 0x08, 0x81, count, 0, 0, 0, 0] : [0xaa, 0x08, code, data[3] ?? 0, 1, 2, 3, 4]
    setTimeout(() => listener?.({ target: { value: new DataView(new Uint8Array(body).buffer) } }), 20)
  }
  const write = {
    uuid: uuid(0xfff5),
    properties: { write: true },
    writeValueWithResponse: async (d: Uint8Array) => { window.writes.push(hex(d)); reply(d) },
  }
  const finis = { uuid: uuid(0xfff0), getCharacteristics: async () => [notify, write],
    getCharacteristic: async (n: number) => (n === 0xfff4 ? notify : write) }
  const serial = { uuid: uuid(0x2a25), properties: { read: true },
    readValue: async () => new DataView(new TextEncoder().encode('SN123').buffer) }
  const info = { uuid: uuid(0x180a), getCharacteristics: async () => [serial] }
  const server = { getPrimaryServices: async () => [finis, info], getPrimaryService: async () => finis }
  const device = { name: 'FINIS SWIMSENSE', id: 'fake-id', addEventListener: () => {},
    gatt: { connected: true, connect: async () => server, disconnect: () => {} } }
  Object.defineProperty(navigator, 'bluetooth', {
    configurable: true, value: { requestDevice: async () => device } })
}

test('reads settings, the count and four workouts with read commands only', async ({ page }) => {
  test.setTimeout(90_000)
  await page.addInitScript(fakeWatch, 5)
  await page.goto('/bt-probe.html')
  await page.getByRole('button', { name: /Connect to the watch/ }).click()
  await expect(page.getByRole('status')).toContainText('Done', { timeout: 80_000 })
  const writes = await page.evaluate(() => window.writes)
  const parts = ['90', '91', 'b0', '92', '93', '94', '95']
  const workouts = [0, 1, 2, 4].flatMap((i) => parts.map((p) => `aa 08 ${p} 0${i} ff`))
  expect(writes).toEqual(['aa 00 80 ff', 'aa 00 b1 ff', 'aa 01 b5 ff', 'aa 00 b7 ff', 'aa 00 81 ff', ...workouts])
  // The old app's write commands (SET settings, SET stats, SET time) are never sent.
  expect(writes.filter((w) => /^aa 08 b[24]|^c2/.test(w))).toEqual([])
  const log = page.getByLabel('Result')
  await expect(log).toContainText('device: name="FINIS SWIMSENSE"')
  await expect(log).toContainText('serial: 53 4e 31 32 33 "SN123"')
  await expect(log).toContainText('workout count: 5')
  await expect(log).toContainText('<- aa 08 95 04 01 02 03 04')
  await expect(page.getByRole('button', { name: /Copy the result/ })).toBeVisible()
})

test('a browser without Bluetooth says so and offers no button', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: undefined }))
  await page.goto('/bt-probe.html')
  await expect(page.getByRole('alert')).toContainText('Chrome on an Android phone')
  await expect(page.getByRole('button', { name: /Connect to the watch/ })).toBeDisabled()
})
