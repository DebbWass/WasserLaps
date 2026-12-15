import { expect, test } from '@playwright/test'
import { signIn } from './helpers'
import { account, august, seed, SEPT_9 } from './seed'

// INC-7: progress over time (SC-08; CR-003, ADR-020). Three August workouts and the AC-002
// workout of 9 September 2019. Freestyle: pace 1:53, 1:53, 1:53, then 1:49; SWOLF 31.1 three
// times, then 29.1; distance per stroke 2.35 m, then 2.78 m.

const pressed = (page: import('@playwright/test').Page, group: string, name: string) =>
  expect(page.getByRole('group', { name: group }).getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')

test.describe('in English', () => {
  test.use({ locale: 'en-US' })

  test('no workouts yet: says where they come from', async ({ page, request }, info) => {
    const { email } = await account(request, info)
    await signIn(page, email)
    await page.getByRole('navigation').getByRole('link', { name: 'Progress' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'No workouts yet' })).toBeVisible()
  })

  test('the four measures and volume; a point opens its workout; the pickers stay in the address', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    for (const d of [5, 7, 8]) await seed(request, uid, august(d))
    await seed(request, uid, SEPT_9)
    await signIn(page, email)
    await page.getByRole('navigation').getByRole('link', { name: 'Progress' }).click()
    await expect(page).toHaveURL(/\/progress$/)

    // Everything, freestyle by default; one pool length, so no pool picker.
    await pressed(page, 'Period', 'All')
    await pressed(page, 'Stroke', 'Freestyle')
    await expect(page.getByRole('group', { name: 'Pool length' })).toHaveCount(0)
    await expect(page.locator('.summary')).toHaveText('4 workouts · 05/08/2019 – 09/09/2019 · 20 m pool')

    const pace = page.getByRole('region', { name: 'Pace per 100, without rest' })
    await expect(pace.locator('.headline')).toContainText('1:49')
    await expect(pace.locator('.headline')).toContainText('As usual') // 2% below the average 1:52
    await expect(pace).toContainText('Average for the period: 1:52')
    await expect(pace).toContainText('Lower is better')
    await expect(pace.getByRole('img')).toHaveAccessibleName('Pace per 100, without rest: 4 workouts from 05/08/2019 to 09/09/2019, latest 1:49')

    const swolf = page.getByRole('region', { name: 'SWOLF' })
    await expect(swolf.locator('.headline')).toContainText('29.1')
    await expect(swolf.locator('.headline')).toContainText('Better than usual')
    const perStroke = page.getByRole('region', { name: 'Distance per stroke' })
    await expect(perStroke.locator('.headline')).toContainText('2.78 m')
    await expect(perStroke.locator('.headline')).toContainText('Better than usual')
    await expect(perStroke).toContainText('Higher is better')
    await expect(page.getByRole('region', { name: 'Strokes per length' }).locator('.headline')).toContainText('7.2')

    const volume = page.getByRole('region', { name: 'Training volume, all strokes' })
    await expect(volume.locator('.headline')).toContainText('4,960 m')
    await expect(volume.locator('.headline')).toContainText('4 workouts')
    await expect(volume.getByRole('img')).toHaveAccessibleName('Distance per month from 08/2019 to 09/2019, 4,960 m in all')
    await volume.getByRole('button', { name: 'Week' }).click()
    await expect(volume.getByRole('img')).toHaveAccessibleName('Distance per week from 05/08/2019 to 09/09/2019, 4,960 m in all')

    // The latest point is chosen; step back, or tap the chart's first point.
    const point = pace.locator('.point')
    await expect(point).toHaveText('09/09/2019 · 1:49')
    await expect(pace.getByRole('button', { name: 'Later workout' })).toBeDisabled()
    await pace.getByRole('button', { name: 'Earlier workout' }).click()
    await expect(point).toHaveText('08/08/2019 · 1:53')
    const box = (await pace.locator('canvas').boundingBox())!
    await page.mouse.click(box.x + 60, box.y + box.height / 2)
    await expect(point).toHaveText('05/08/2019 · 1:53')
    await expect(pace.getByRole('button', { name: 'Earlier workout' })).toBeDisabled()

    // Backstroke: only 9 September has 100 m of it, so no comparison yet.
    await page.getByRole('group', { name: 'Stroke' }).getByRole('button', { name: 'Backstroke' }).click()
    await expect(page).toHaveURL(/stroke=back/)
    await expect(page.locator('.summary')).toContainText('4 workouts')
    await expect(pace).toContainText('Compared after 3 earlier workouts on the chart')
    await expect(pace.locator('.verdict')).toHaveCount(0)

    // Butterfly was not swum: one note instead of the four cards; volume stays.
    await page.getByRole('group', { name: 'Stroke' }).getByRole('button', { name: 'Butterfly' }).click()
    await expect(page.locator('.progress-grid')).toContainText('No workout in this period has at least 100 m of butterfly.')
    await expect(page.locator('.progress-card')).toHaveCount(1)

    // 3 months back from today: nothing.
    await page.getByRole('group', { name: 'Period' }).getByRole('button', { name: '3 months' }).click()
    await expect(page.locator('main')).toContainText('No workouts in this period. Latest workout: 09/09/2019.')

    // Open a workout from the chart and come back: the pickers are kept.
    await page.getByRole('group', { name: 'Period' }).getByRole('button', { name: 'All' }).click()
    await page.getByRole('group', { name: 'Stroke' }).getByRole('button', { name: 'Freestyle' }).click()
    const open = page.getByRole('region', { name: 'SWOLF' }).getByRole('link', { name: 'Open workout' })
    expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44) // NFR-006, BUG-001
    await open.click()
    await expect(page).toHaveURL(/\/workouts\//)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('09/09/2019')
    await page.goBack()
    await pressed(page, 'Stroke', 'Freestyle')
    await pressed(page, 'Period', 'All')
    await expect(page.getByRole('region', { name: 'Training volume, all strokes' }).getByRole('img')).toHaveAccessibleName(/^Distance per week/)
  })

  test('more than one pool length: a pool picker, the most distance first', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    for (const d of [5, 7]) await seed(request, uid, august(d))
    await seed(request, uid, SEPT_9, { poolM: 25, lengths: 50 })
    await signIn(page, email)
    await page.goto('/progress')
    await pressed(page, 'Pool length', '20 m')
    await expect(page.locator('.summary')).toHaveText('3 workouts · 05/08/2019 – 09/09/2019')
    await expect(page.getByRole('region', { name: 'SWOLF' }).getByRole('img')).toHaveAccessibleName(/2 workouts/)
    await page.getByRole('group', { name: 'Pool length' }).getByRole('button', { name: '25 m' }).click()
    await expect(page.getByRole('region', { name: 'SWOLF' }).getByRole('img')).toHaveAccessibleName(/: 1 workout from/)
    // Volume counts every pool.
    await expect(page.getByRole('region', { name: 'Training volume, all strokes' }).locator('.headline')).toContainText('3,720 m')
  })
})

test.describe('in Hebrew', () => {
  test.use({ locale: 'he-IL' })

  test('right to left, neutral texts', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    for (const d of [5, 7, 8]) await seed(request, uid, august(d))
    await seed(request, uid, SEPT_9)
    await signIn(page, email)
    await page.getByRole('navigation').getByRole('link', { name: 'התקדמות' }).click()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('heading', { level: 1, name: 'התקדמות' })).toBeVisible()
    await pressed(page, 'סגנון', 'חתירה')
    await expect(page.locator('.summary')).toHaveText('4 אימונים · 5.8.2019 – 9.9.2019 · בריכה של 20 מ׳')
    const swolf = page.getByRole('region', { name: 'SWOLF' })
    await expect(swolf.locator('.headline')).toContainText('טוב מהרגיל')
    await expect(swolf).toContainText('נמוך יותר זה טוב יותר')
    await expect(page.getByRole('region', { name: 'נפח אימונים, כל הסגנונות' })).toContainText('4,960 מ׳')
  })
})
