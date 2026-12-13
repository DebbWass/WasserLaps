import { expect, test } from '@playwright/test'
import { createUser, PASSWORD, signIn, uniqueEmail } from './helpers'

// INC-2 part 2: settings saved per user (REQ-010, REQ-011, REQ-017; AC-005 and AC-010
// "survives sign-out and sign-in"), screen as in the SC-07 wireframe (ADR-017).

test.use({ locale: 'en-US' })

test('choices follow the account to another device', async ({ page, browser, request }, info) => {
  const email = uniqueEmail(info)
  await createUser(request, email)
  await signIn(page, email)
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()

  await expect(page.getByRole('radio', { name: 'Metres' })).toBeChecked()
  await page.getByRole('radio', { name: 'Yards' }).check()
  await page.getByRole('radio', { name: 'Light' }).check()
  await page.getByRole('radio', { name: 'עברית' }).check()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

  // Another device: a fresh browser with nothing stored, English and dark until sign-in.
  const other = await browser.newContext({ locale: 'en-US', baseURL: info.project.use.baseURL })
  const phone = await other.newPage()
  await phone.goto('/sign-in')
  await expect(phone.locator('html')).toHaveAttribute('data-theme', 'dark')
  await phone.locator('input[name=email]').fill(email)
  await phone.locator('input[name=password]').fill(PASSWORD)
  await phone.getByRole('button', { name: 'Sign in' }).click()
  await expect(phone.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(phone.locator('html')).toHaveAttribute('data-theme', 'light')
  await phone.getByRole('navigation').getByRole('link', { name: 'הגדרות' }).click()
  await expect(phone.getByRole('radio', { name: 'יארדים' })).toBeChecked()

  // A change there reaches the first device without a reload.
  await phone.getByRole('radio', { name: 'כהה' }).check()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await other.close()
})

test('choices survive signing out and in again', async ({ page, request }, info) => {
  const email = uniqueEmail(info)
  await createUser(request, email)
  await signIn(page, email)
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: 'Yards' }).check()
  await page.getByRole('button', { name: 'Sign out' }).click()
  // Sign-out first saves what is still on its way; leaving the page before it ends would cut it.
  await expect(page).toHaveURL(/\/sign-in$/)
  await page.evaluate(() => localStorage.clear())
  await signIn(page, email)
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('radio', { name: 'Yards' })).toBeChecked()
  await expect(page.getByText('Distances and pace per 100 use the chosen unit.')).toBeVisible()
})

test('a first sign-in keeps what was chosen before signing in', async ({ page, request }, info) => {
  const email = uniqueEmail(info)
  await createUser(request, email)
  await page.goto('/sign-in')
  await page.getByRole('button', { name: 'Switch to the light theme' }).click()
  await signIn(page, email)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})
