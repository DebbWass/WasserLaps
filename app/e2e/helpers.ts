import { expect, type APIRequestContext, type Page, type TestInfo } from '@playwright/test'

// Accounts are made directly in the Auth emulator (sign-up is closed in the real project,
// Q2). Every test gets its own address, so tests can run in parallel.
const AUTH = 'http://127.0.0.1:9099'
const PROJECT = 'demo-wasserlaps'

export const PASSWORD = 'Laps-2026-test'

export function uniqueEmail(info: TestInfo): string {
  return `owner-${info.project.name}-${info.workerIndex}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
}

export async function createUser(request: APIRequestContext, email: string, password = PASSWORD) {
  const r = await request.post(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
    data: { email, password, returnSecureToken: true },
  })
  expect(r.ok(), await r.text()).toBe(true)
}

/** Opens the app, signs in through the sign-in screen and waits for the workout list. */
export async function signIn(page: Page, email: string, password = PASSWORD, signInLabel = /^(Sign in|כניסה)$/) {
  await page.goto('/')
  await expect(page).toHaveURL(/\/sign-in$/)
  await page.locator('input[name=email]').fill(email)
  await page.locator('input[name=password]').fill(password)
  await page.getByRole('button', { name: signInLabel }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
}

export async function createAndSignIn(page: Page, request: APIRequestContext, info: TestInfo): Promise<string> {
  const email = uniqueEmail(info)
  await createUser(request, email)
  await signIn(page, email)
  return email
}

/** The password-reset code the emulator "sent" to this address (it keeps them instead of mailing). */
export async function resetCode(request: APIRequestContext, email: string): Promise<string | undefined> {
  const r = await request.get(`${AUTH}/emulator/v1/projects/${PROJECT}/oobCodes`)
  const { oobCodes } = (await r.json()) as { oobCodes: { email: string; requestType: string; oobCode: string }[] }
  return oobCodes.filter((c) => c.email === email && c.requestType === 'PASSWORD_RESET').pop()?.oobCode
}

/** What the link in the reset email does: set a new password with the code. */
export async function useResetCode(request: APIRequestContext, oobCode: string, newPassword: string) {
  const r = await request.post(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo-key`, {
    data: { oobCode, newPassword },
  })
  expect(r.ok(), await r.text()).toBe(true)
}

/**
 * Signs out from Settings and waits until the app has started afresh on the sign-in page:
 * sign-out deletes the device's copy of the workouts and then reloads (ADR-022).
 */
export async function signOut(page: Page) {
  await page.evaluate(() => ((window as unknown as { beforeSignOut?: boolean }).beforeSignOut = true))
  await page.getByRole('button', { name: /^(Sign out|יציאה)$/ }).click()
  await page.waitForFunction(() => !(window as unknown as { beforeSignOut?: boolean }).beforeSignOut && location.pathname === '/sign-in')
  await page.waitForLoadState()
}
