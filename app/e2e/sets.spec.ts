import { expect, test, type Page } from '@playwright/test'
import { PASSWORD, signIn } from './helpers'
import { account, DEVICE, MEDLEY, MEDLEY_DETAIL, seed, seedDetail } from './seed'

// INC-5: the set chart and set list of the workout screen (REQ-008, REQ-009; AC-004), as in
// the wireframe approved in ADR-021. The chart runs left to right in both languages (ADR-011).

const KEY = `${DEVICE}_${MEDLEY.startEpoch}`
/** An earlier workout with the same sets, for previous / next. */
const EARLIER = { ...MEDLEY, start: '2019-10-08T16:37:57', startEpoch: MEDLEY.startEpoch - 7 * 86400 }

/** The bars of the chart in drawing order: set, stroke, left edge, width. */
async function bars(page: Page) {
  return page.locator('.set-chart rect.bar').evaluateAll((els) =>
    els.map((e) => ({ set: Number(e.getAttribute('data-set')), stroke: e.getAttribute('data-stroke'), x: Number(e.getAttribute('x')), w: Number(e.getAttribute('width')) })),
  )
}

async function medley(page: Page, request: Parameters<typeof seed>[0], info: Parameters<typeof account>[1], hebrew = false) {
  const { email, uid } = await account(request, info)
  for (const w of [EARLIER, MEDLEY]) {
    await seed(request, uid, w)
    await seedDetail(request, uid, w.startEpoch, MEDLEY_DETAIL)
  }
  await signIn(page, email, PASSWORD, hebrew ? /^כניסה$/ : undefined)
}

test.describe('in English', () => {
  test.use({ locale: 'en-US' })

  test('a bar per set, a medley in its order, the set list and its lengths', async ({ page, request }, info) => {
    await medley(page, request, info)
    await page.goto(`/workouts/${KEY}`)

    // AC-004: the mixed set is drawn as butterfly, backstroke, breaststroke, freestyle, left to right.
    await expect(page.locator('.set-chart rect.bar')).toHaveCount(6)
    const b = await bars(page)
    expect(b.map((x) => `${x.set}${x.stroke}`)).toEqual(['1free', '2fly', '2back', '2breast', '2free', '3back'])
    for (let i = 1; i < b.length; i++) expect(b[i]!.x).toBeGreaterThan(b[i - 1]!.x)
    // On the distance axis every length is as wide as the others.
    expect(Math.abs(b[1]!.w - b[2]!.w)).toBeLessThan(1)

    const card = page.locator('.sets-card')
    await expect(card.getByRole('button', { name: 'Pace per 100' })).toHaveAttribute('aria-pressed', 'true')
    await expect(card.getByRole('button', { name: 'Distance', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(card.locator('.legend')).toContainText('Workout average 1:54')
    await expect(card.locator('.legend')).toContainText('Lower is better')

    const list = page.locator('.set-list')
    await expect(list.getByRole('heading')).toHaveText('3 sets')
    const rows = list.locator('li')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(1)).toContainText('Mixed: Butterfly, Backstroke, Breaststroke, Freestyle')
    for (const v of ['80 m', '1:38', '2:03', '1:42']) await expect(rows.nth(1)).toContainText(v)

    // A bar opens its set: the row's lengths, and the set in the address.
    await page.locator('.set-chart rect.bar[data-set="2"]').first().click()
    await expect(page).toHaveURL(/[?&]set=2/)
    await expect(rows.nth(1).getByRole('button')).toHaveAttribute('aria-expanded', 'true')
    const lengths = rows.nth(1).locator('table.lengths tbody tr')
    await expect(lengths).toHaveCount(4)
    await expect(lengths.nth(0)).toContainText('Butterfly')
    await expect(lengths.nth(0)).toContainText('0:25')
    await expect(lengths.nth(0)).toContainText('34')
    await expect(card.locator('.point')).toContainText('Set 2 · Mixed: Butterfly, Backstroke, Breaststroke, Freestyle · 2:03 per 100 m')
    expect((await bars(page)).filter((x) => x.set !== 2).length).toBe(2)
    await expect(page.locator('.set-chart rect.bar.dim')).toHaveCount(2)

    // Earlier / later move between sets without a mouse; a row closes on a second press.
    await card.getByRole('button', { name: 'Later set' }).click()
    await expect(card.locator('.point')).toContainText('Set 3 · Backstroke')
    await expect(card.getByRole('button', { name: 'Later set' })).toBeDisabled()
    await card.getByRole('button', { name: 'Earlier set' }).click()
    await card.getByRole('button', { name: 'Earlier set' }).click()
    await expect(card.locator('.point')).toContainText('Set 1 · Freestyle')
    await rows.nth(0).getByRole('button').click()
    await expect(page).not.toHaveURL(/set=/)
    await expect(list.locator('table.lengths')).toHaveCount(0)

    // SWOLF on the time axis: the rest shows as gaps, and the list shows the chosen measure.
    await card.getByRole('button', { name: 'SWOLF', exact: true }).click()
    await card.getByRole('button', { name: 'Time', exact: true }).click()
    await expect(page).toHaveURL(/m=swolf/)
    await expect(page).toHaveURL(/x=time/)
    await expect(card.locator('.legend')).toContainText('Workout average 30.6')
    await expect(list.locator('.set-head')).toContainText('SWOLF')
    await expect(rows.nth(1)).toContainText('32.5')
    const t = await bars(page)
    expect(t[1]!.x - (t[0]!.x + t[0]!.w)).toBeGreaterThan(10)

    // Backstroke tab: only its parts, its own average, the sets with it.
    await page.getByRole('tab', { name: 'Backstroke' }).click()
    await expect(page).toHaveURL(/tab=back/)
    await expect(page).toHaveURL(/m=swolf/)
    expect((await bars(page)).map((x) => `${x.set}${x.stroke}`)).toEqual(['2back', '3back'])
    await expect(card.getByRole('heading')).toHaveText('Sets · Backstroke')
    await expect(list.getByRole('heading')).toHaveText('2 sets with Backstroke')
    await expect(rows.nth(0)).toContainText('Backstroke, part of a mixed set (Butterfly, Backstroke, Breaststroke, Freestyle)')
    await expect(rows.nth(0)).toContainText('31.0')
    await card.getByRole('button', { name: 'Pace per 100' }).click()
    await expect(card.locator('.legend')).toContainText('Backstroke average 1:55')

    // Previous keeps the tab, measure and axis.
    await page.getByRole('link', { name: 'Previous workout' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('08/10/2019')
    await expect(page).toHaveURL(/tab=back/)
    await expect(page).toHaveURL(/x=time/)
    await expect(page.locator('.set-chart rect.bar')).toHaveCount(2)
  })

  test('an old set address opens that set in the list', async ({ page, request }, info) => {
    await medley(page, request, info)
    await page.goto(`/workouts/${KEY}/sets/2`)
    await expect(page).toHaveURL(new RegExp(`/workouts/${KEY}\\?set=2$`))
    await expect(page.locator('.set-list table.lengths tbody tr')).toHaveCount(4)
  })

  test('a workout whose sets cannot be read says so', async ({ page, request }, info) => {
    const { email, uid } = await account(request, info)
    await seed(request, uid, MEDLEY)
    await signIn(page, email)
    await page.goto(`/workouts/${KEY}`)
    await expect(page.getByRole('alert')).toContainText('The sets of this workout could not be loaded')
    await expect(page.locator('.metrics')).toContainText('160 m')
  })
})

test.describe('in Hebrew', () => {
  test.use({ locale: 'he-IL' })

  test('the chart still runs left to right; the list reads right to left, gender-neutral', async ({ page, request }, info) => {
    await medley(page, request, info, true)
    await page.goto(`/workouts/${KEY}`)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.locator('.set-chart')).toHaveAttribute('dir', 'ltr')
    const b = await bars(page)
    expect(b.map((x) => `${x.set}${x.stroke}`)).toEqual(['1free', '2fly', '2back', '2breast', '2free', '3back'])
    for (let i = 1; i < b.length; i++) expect(b[i]!.x).toBeGreaterThan(b[i - 1]!.x)
    // The y axis is on the left, before the first bar.
    const tickX = await page.locator('.set-chart text.tick').first().getAttribute('x')
    expect(Number(tickX)).toBeLessThan(b[0]!.x)

    const card = page.locator('.sets-card')
    await expect(card.getByRole('heading')).toHaveText('סטים')
    await expect(card.locator('.legend')).toContainText('ממוצע האימון 1:54')
    await expect(card.locator('.point')).toContainText('בחירה בעמודה או בסט מציגה את הבריכות שלו')
    const rows = page.locator('.set-list li')
    await expect(rows.nth(1)).toContainText('מעורב: פרפר, גב, חזה, חתירה')
    await rows.nth(1).getByRole('button').click()
    await expect(card.locator('.point')).toContainText('סט 2')
    await expect(rows.nth(1).locator('table.lengths')).toContainText('תנועות')

    // Earlier is on the left, as on the chart.
    const earlier = await card.getByRole('button', { name: 'הסט הקודם' }).boundingBox()
    const later = await card.getByRole('button', { name: 'הסט הבא' }).boundingBox()
    expect(earlier!.x).toBeLessThan(later!.x)
  })
})
