import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { PASSWORD, signIn } from './helpers'
import { account, DEVICE, encode, FIRESTORE, MEDLEY, MEDLEY_DETAIL, OWNER, seed, seedDetail, type Value } from './seed'

// INC-8 (REQ-020, AC-014, ADR-024): Settings › Reset data deletes every workout, set,
// length, debug copy, import record, deleted-workout record and weight point (ADR-027), and
// nothing else.

const SETTINGS = { language: 'auto', theme: 'light', units: 'yd', watchNames: { [DEVICE]: 'Pool watch' } }

async function put(request: APIRequestContext, path: string, fields: Record<string, Value>) {
  const r = await request.patch(`${FIRESTORE}/${path}`, { headers: OWNER, data: { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, encode(v)])) } })
  expect(r.ok(), await r.text()).toBe(true)
}

async function count(request: APIRequestContext, path: string): Promise<number> {
  const r = await request.get(`${FIRESTORE}/${path}?pageSize=300`, { headers: OWNER })
  return ((await r.json()) as { documents?: unknown[] }).documents?.length ?? 0
}

/** An account with `n` workouts, each with sets, lengths and a debug copy, plus an import and a deleted-workout record. */
async function full(page: Page, request: APIRequestContext, info: Parameters<typeof account>[1], n: number, hebrew = false) {
  const { email, uid } = await account(request, info)
  await put(request, `users/${uid}`, { settings: SETTINGS })
  for (let i = 0; i < n; i++) {
    const w = { ...MEDLEY, startEpoch: MEDLEY.startEpoch - i * 86400, start: new Date((MEDLEY.startEpoch - i * 86400) * 1000).toISOString().slice(0, 19) }
    await seed(request, uid, w)
    await seedDetail(request, uid, w.startEpoch, MEDLEY_DETAIL)
    await put(request, `users/${uid}/workouts/${DEVICE}_${w.startEpoch}/debug/wrk`, { importId: 'imp1', name: '00000001.WRK' })
  }
  await put(request, `users/${uid}/imports/imp1`, { importedAt: Date.now() })
  await put(request, `users/${uid}/deleted/${DEVICE}_1`, { start: '2019-01-01T10:00:00', distanceM: 100, deletedAt: Date.now() })
  await put(request, `users/${uid}/weights/1765800000000`, { at: 1765800000000, weight: 72, weightUnit: 'kg', weightKg: 72, age: 43, sex: 'female', deviceId: DEVICE })
  await signIn(page, email, PASSWORD, hebrew ? /^כניסה$/ : undefined)
  await expect(page.locator('.workout-row')).toHaveCount(n)
  await page.getByRole('navigation').getByRole('link', { name: hebrew ? 'הגדרות' : 'Settings' }).click()
  return { uid, card: page.locator('section.reset-data') }
}

async function nothingLeft(request: APIRequestContext, uid: string) {
  for (const p of ['workouts', 'imports', 'deleted', 'weights']) expect(await count(request, `users/${uid}/${p}`), p).toBe(0)
  const key = `${DEVICE}_${MEDLEY.startEpoch}`
  for (const p of ['detail/data', 'debug/wrk']) expect((await request.get(`${FIRESTORE}/users/${uid}/workouts/${key}/${p}`, { headers: OWNER })).status()).toBe(404)
  // The settings and watch names stay.
  const user = (await (await request.get(`${FIRESTORE}/users/${uid}`, { headers: OWNER })).json()) as { fields: { settings: { mapValue: { fields: Record<string, { stringValue?: string; mapValue?: { fields: Record<string, { stringValue: string }> } }> } } } }
  const s = user.fields.settings.mapValue.fields
  expect(s.units!.stringValue).toBe('yd')
  expect(s.watchNames!.mapValue!.fields[DEVICE]!.stringValue).toBe('Pool watch')
}

test.describe('in English', () => {
  test.use({ locale: 'en-US' })

  test('the word must be typed; cancel keeps everything; then everything goes but the settings', async ({ page, request }, info) => {
    const { uid, card } = await full(page, request, info, 2)
    await expect(card).toContainText('Deletes every workout in the account: 2 workouts · 6 sets · 16 lengths')
    await card.getByRole('button', { name: 'Reset data…' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading')).toHaveText('Delete all data in the account?')
    await expect(dialog).toContainText('This cannot be undone.')
    const word = dialog.getByLabel('To confirm, type DELETE')
    const confirm = dialog.getByRole('button', { name: 'Delete everything' })
    await expect(word).toBeFocused()
    await expect(confirm).toBeDisabled()
    await word.fill('DELET')
    await expect(confirm).toBeDisabled()
    await word.press('Enter')
    await expect(dialog).toBeVisible()

    // "Export to CSV" in the dialog leads to the export button.
    await dialog.getByRole('button', { name: 'Export to CSV' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.locator('#export-csv')).toBeFocused()

    await card.getByRole('button', { name: 'Reset data…' }).click()
    await expect(word).toHaveValue('')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect(await count(request, `users/${uid}/workouts`)).toBe(2)

    await card.getByRole('button', { name: 'Reset data…' }).click()
    await word.fill('delete')
    await confirm.click()
    await expect(card.getByRole('status')).toHaveText('All data was deleted. Settings were kept.')
    await expect(dialog).toBeHidden()
    await nothingLeft(request, uid)
    await expect(page.getByRole('radio', { name: 'Yards' })).toBeChecked()
    await page.getByRole('navigation').getByRole('link', { name: 'Workouts' }).click()
    await expect(page.getByText('No workouts yet')).toBeVisible()
  })

  test('a lost connection stops it; continue carries on from there', async ({ page, request }, info) => {
    const { uid, card } = await full(page, request, info, 12)
    await card.getByRole('button', { name: 'Reset data…' }).click()
    const dialog = page.getByRole('dialog')
    // When the first 5 are deleted, the browser reports the connection gone.
    await page.evaluate(() => {
      const watch = new MutationObserver(() => {
        if (/Deleting workouts… 5 of 12/.test(document.querySelector('dialog')?.textContent ?? '')) {
          watch.disconnect()
          window.dispatchEvent(new Event('offline'))
        }
      })
      watch.observe(document.body, { subtree: true, childList: true, characterData: true })
    })
    await dialog.getByLabel('To confirm, type DELETE').fill('DELETE')
    await dialog.getByRole('button', { name: 'Delete everything' }).click()
    await expect(card.getByRole('alert')).toContainText(/Deleting stopped: (5|10) of 12 workouts deleted/)
    await expect(dialog).toBeHidden()
    await expect(card.getByRole('button', { name: 'Continue deleting' })).toBeDisabled()
    await expect(card).toContainText('Resetting needs an internet connection.')
    expect(await count(request, `users/${uid}/workouts`)).toBeGreaterThan(0)

    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await card.getByRole('button', { name: 'Continue deleting' }).click()
    await expect(card.getByRole('status')).toHaveText('All data was deleted. Settings were kept.')
    await nothingLeft(request, uid)
  })

  test('offline it waits for a connection; with nothing to delete there is no button', async ({ page, context, request }, info) => {
    const { uid, card } = await full(page, request, info, 1)
    await context.setOffline(true)
    await expect(card.getByRole('button', { name: 'Reset data…' })).toBeDisabled()
    await expect(card).toContainText('Resetting needs an internet connection.')
    await context.setOffline(false)
    await card.getByRole('button', { name: 'Reset data…' }).click()
    await page.getByRole('dialog').getByLabel('To confirm, type DELETE').fill('DELETE')
    await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click()
    await expect(card.getByRole('status')).toHaveText('All data was deleted. Settings were kept.')
    await nothingLeft(request, uid)
    await page.reload()
    await expect(page.locator('section.reset-data')).toContainText('There is no data to delete.')
    await expect(page.locator('section.reset-data').getByRole('button')).toHaveCount(0)
  })
})

test.describe('in Hebrew', () => {
  test.use({ locale: 'he-IL' })

  test('the Hebrew word confirms; texts gender-neutral', async ({ page, request }, info) => {
    const { uid, card } = await full(page, request, info, 2, true)
    await expect(card).toContainText('מחיקה של כל האימונים בחשבון: 2 אימונים · 6 סטים · 16 בריכות')
    await card.getByRole('button', { name: 'איפוס הנתונים…' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading')).toHaveText('למחוק את כל הנתונים בחשבון?')
    const word = dialog.getByLabel('כדי לאשר, יש להקליד מחיקה')
    await word.fill('DELETE')
    await expect(dialog.getByRole('button', { name: 'מחיקת הכול' })).toBeDisabled()
    await word.fill('מחיקה')
    await dialog.getByRole('button', { name: 'מחיקת הכול' }).click()
    await expect(card.getByRole('status')).toHaveText('כל הנתונים נמחקו. ההגדרות נשמרו.')
    await nothingLeft(request, uid)
  })
})
