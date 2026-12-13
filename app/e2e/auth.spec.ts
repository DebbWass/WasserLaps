import { expect, test } from '@playwright/test'
import { createAndSignIn, createUser, PASSWORD, resetCode, signIn, uniqueEmail, useResetCode } from './helpers'

// INC-2: sign in, forgot password, sign out (REQ-012, AC-007 app side, AC-012), on the
// Auth emulator. Screens as in the wireframes approved on 2026-12-13.

test.describe('English', () => {
  test.use({ locale: 'en-US' })

  test('signed out, every screen leads to sign in; after signing in you land where you were going', async ({ page, request }, info) => {
    const email = uniqueEmail(info)
    await createUser(request, email)
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/sign-in$/)
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await page.locator('input[name=email]').fill(email)
    await page.locator('input[name=password]').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(page.getByText(email)).toBeVisible()
  })

  test('empty fields and a wrong password give clear messages', async ({ page, request }, info) => {
    const email = uniqueEmail(info)
    await createUser(request, email)
    await page.goto('/sign-in')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toHaveText('Enter your email.')
    await page.locator('input[name=email]').fill(email)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toHaveText('Enter your password.')
    await page.locator('input[name=password]').fill('not-the-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText("The email or password isn't right")
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test('an unknown address gets the same message as a wrong password', async ({ page }, info) => {
    await page.goto('/sign-in')
    await page.locator('input[name=email]').fill(uniqueEmail(info))
    await page.locator('input[name=password]').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText("The email or password isn't right")
  })

  test('the password can be shown and hidden', async ({ page }) => {
    await page.goto('/sign-in')
    const field = page.locator('input[name=password]')
    await field.fill('secret')
    await expect(field).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Show password' }).click()
    await expect(field).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Hide password' }).click()
    await expect(field).toHaveAttribute('type', 'password')
  })

  test('the session survives a reload; signing out returns to sign in and stays there', async ({ page, request }, info) => {
    await createAndSignIn(page, request, info)
    await page.reload()
    await expect(page.getByRole('navigation')).toBeVisible()
    await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/sign-in$/)
    await page.goto('/')
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test('AC-012: forgot password, reset by the emailed link, sign in with the new password', async ({ page, request }, info) => {
    const email = uniqueEmail(info)
    await createUser(request, email)
    await page.goto('/sign-in')
    await page.locator('input[name=email]').fill(email)
    await page.getByRole('link', { name: 'Forgot password' }).click()
    await expect(page).toHaveURL(/\/forgot-password$/)
    await expect(page.locator('input[name=email]')).toHaveValue(email) // carried over
    await page.getByRole('button', { name: 'Send link' }).click()
    await expect(page.getByRole('heading', { name: 'Link sent' })).toBeVisible()
    await expect(page.getByRole('status')).toContainText('If this address is registered')

    const code = await resetCode(request, email)
    expect(code).toBeTruthy()
    await useResetCode(request, code!, 'New-pass-2026')

    await page.getByRole('link', { name: 'Back to sign in' }).last().click()
    await page.locator('input[name=email]').fill(email)
    await page.locator('input[name=password]').fill(PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText("isn't right") // the old password no longer works
    await page.locator('input[name=password]').fill('New-pass-2026')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('navigation')).toBeVisible()
  })

  test('AC-012: an unknown address gets the same "sent" answer; a malformed one is caught', async ({ page }, info) => {
    await page.goto('/forgot-password')
    await page.locator('input[name=email]').fill('not-an-email')
    await page.getByRole('button', { name: 'Send link' }).click()
    await expect(page.getByRole('alert')).toHaveText('Enter a valid email address.')
    await page.locator('input[name=email]').fill(uniqueEmail(info))
    await page.getByRole('button', { name: 'Send link' }).click()
    await expect(page.getByRole('heading', { name: 'Link sent' })).toBeVisible()
  })

  test('language and theme can be switched on the sign-in screen', async ({ page }) => {
    await page.goto('/sign-in')
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await page.getByRole('button', { name: 'עברית' }).click()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('button', { name: 'כניסה' })).toBeVisible()
    await page.getByRole('button', { name: 'מעבר לערכת צבעים בהירה' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.getByRole('button', { name: 'English' }).click()
    await page.getByRole('button', { name: 'Switch to the dark theme' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  })
})

test.describe('Hebrew', () => {
  test.use({ locale: 'he-IL' })

  test('sign in in Hebrew, right to left, with the Hebrew messages', async ({ page, request }, info) => {
    const email = uniqueEmail(info)
    await createUser(request, email)
    await page.goto('/sign-in')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await page.locator('input[name=email]').fill(email)
    await page.locator('input[name=password]').fill('wrong')
    await page.getByRole('button', { name: 'כניסה' }).click()
    await expect(page.getByRole('alert')).toContainText('האימייל או הסיסמה לא נכונים')
    await signIn(page, email)
    await expect(page.getByRole('navigation').getByRole('link', { name: 'אימונים' })).toBeVisible()
  })

  test('forgot password in Hebrew', async ({ page }, info) => {
    await page.goto('/sign-in')
    await page.getByRole('link', { name: 'שכחתי סיסמה' }).click()
    await page.locator('input[name=email]').fill(uniqueEmail(info))
    await page.getByRole('button', { name: 'שליחת קישור' }).click()
    await expect(page.getByRole('heading', { name: 'הקישור נשלח' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'חזרה לכניסה' }).first()).toBeVisible()
  })
})
