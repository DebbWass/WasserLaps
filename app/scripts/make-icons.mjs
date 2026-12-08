// Renders docs/brand/icon.svg (approved) into the PNG icons the installable app needs,
// using the Edge browser already on Windows through Playwright. Run: npm run icons
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const svgPath = here('../../docs/brand/icon.svg')
const out = here('../public/icons/')
mkdirSync(out, { recursive: true })
copyFileSync(svgPath, here('../public/favicon.svg'))

const svg = readFileSync(svgPath, 'utf8')
const sizes = { 'icon-192.png': 192, 'icon-512.png': 512, 'apple-touch-icon-180.png': 180 }

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'msedge' })
const page = await browser.newPage()
for (const [name, size] of Object.entries(sizes)) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
  )
  await page.locator('svg').screenshot({ path: out + name, omitBackground: true })
  console.log('wrote public/icons/' + name)
}
await browser.close()
