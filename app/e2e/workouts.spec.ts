import { expect, test } from '@playwright/test'
import { PASSWORD, signIn } from './helpers'
import { account, august, encode, FIRESTORE, OWNER, seed, SEPT_9 } from './seed'

// INC-4: workout list and workout screen (REQ-004..007, REQ-010; AC-002), as in the SC-03 and
// SC-05 wireframes (ADR-019). Workouts are written straight into the emulator here; the
// import that writes them is tested in import.spec.ts.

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
