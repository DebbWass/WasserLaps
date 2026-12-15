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

// BUG-003: on the phone the bottom bar stays on screen while a long page scrolls; on the PC
// it is the side column.
test.describe('navigation bar', () => {
  test.use({ locale: 'en-US' })

  test('stays at the bottom of the phone screen while the page scrolls', async ({ page, request, isMobile }, info) => {
    test.skip(!isMobile, 'the bottom bar is the phone layout')
    await createAndSignIn(page, request, info)
    await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeAttached()
    const nav = page.getByRole('navigation')
    const viewport = page.viewportSize()!
    const scrollable = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    expect(scrollable).toBeGreaterThan(200) // Settings is longer than the phone's screen
    for (const y of [0, scrollable / 2, scrollable]) {
      await page.evaluate((top) => window.scrollTo(0, top), y)
      const box = (await nav.boundingBox())!
      expect(Math.abs(box.y + box.height - viewport.height)).toBeLessThanOrEqual(1)
    }
    // At the end of the page nothing is hidden behind the bar.
    const signOut = (await page.getByRole('button', { name: 'Sign out' }).boundingBox())!
    expect(signOut.y + signOut.height).toBeLessThanOrEqual((await nav.boundingBox())!.y)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2))
    await nav.getByRole('link', { name: 'Progress' }).click()
    await expect(page).toHaveURL(/\/progress$/)
  })

  test('is a side column on the PC', async ({ page, request, isMobile }, info) => {
    test.skip(isMobile, 'the side column is the PC layout')
    await createAndSignIn(page, request, info)
    const nav = (await page.getByRole('navigation').boundingBox())!
    const main = (await page.locator('main').boundingBox())!
    expect(nav.x + nav.width).toBeLessThanOrEqual(main.x + 1)
    expect(await page.getByRole('navigation').evaluate((e) => getComputedStyle(e).position)).toBe('static')
  })
})
