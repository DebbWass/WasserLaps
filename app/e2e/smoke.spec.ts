import { expect, test } from '@playwright/test'
import { createAndSignIn } from './helpers'

// Stage 3 smoke test (TASK-024): the shell opens, follows the device language, and the
// language and theme switches work and survive a reload (REQ-011, REQ-017, AC-006, AC-010).
// Since INC-2 the shell needs a signed-in user (an emulator account per test).

test.describe('Hebrew device', () => {
  test.use({ locale: 'he-IL' })

  test('opens in Hebrew, right to left, dark', async ({ page, request }, info) => {
    await createAndSignIn(page, request, info)
    const html = page.locator('html')
    await expect(html).toHaveAttribute('lang', 'he')
    await expect(html).toHaveAttribute('dir', 'rtl')
    await expect(html).toHaveAttribute('data-theme', 'dark')
    await expect(page.getByRole('navigation').getByRole('link', { name: 'אימונים' })).toBeVisible()
    await expect(page).toHaveTitle('WasserLaps')
  })
})

test.describe('English device', () => {
  test.use({ locale: 'en-US' })

  test('opens in English, left to right, dark', async ({ page, request }, info) => {
    await createAndSignIn(page, request, info)
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Workouts' })).toBeVisible()
  })

  test('switching language and theme works and survives a reload', async ({ page, request }, info) => {
    await createAndSignIn(page, request, info)
    await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
    await page.getByRole('radio', { name: 'עברית' }).check()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await page.getByRole('radio', { name: 'בהירה' }).check()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    expect(bg).toBe('rgb(242, 248, 251)') // light theme bg #F2F8FB

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

    await page.getByRole('radio', { name: 'שפת המכשיר' }).check()
    await page.getByRole('radio', { name: 'Dark' }).check()
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })

  test('unknown address shows a way back', async ({ page, request }, info) => {
    await createAndSignIn(page, request, info)
    await page.goto('/no-such-page')
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to workouts' }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('installable: manifest and icons are served', async ({ request }) => {
    for (const path of ['/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png']) {
      expect((await request.get(path)).ok(), path).toBe(true)
    }
  })

  test('Firebase emulators are reachable for the app', async ({ request }) => {
    // Auth emulator answers on its port; the app is built to use it (VITE_USE_EMULATORS).
    expect((await request.get('http://127.0.0.1:9099/')).ok()).toBe(true)
    expect((await request.get('http://127.0.0.1:8080/')).ok()).toBe(true)
  })
})
