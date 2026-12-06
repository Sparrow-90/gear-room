// Renders each fixture type on the dev-only ?thumb=<type> page and saves public/fixtures/<type>.png (144 px, transparent).
// Needs the dev server (npm run dev) on BASE_URL (default http://localhost:5173).
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const TYPES = ['shelf', 'cabinet', 'table', 'case', 'hanger', 'pegboard', 'stand_box']
const OUT = new URL('../public/fixtures/', import.meta.url)

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 400, height: 400 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
for (const type of TYPES) {
  await page.goto(`${BASE}/?thumb=${type}`)
  const el = page.locator('[data-png^="data:image/png"]')
  await el.waitFor({ timeout: 20000 })
  const png = (await el.getAttribute('data-png')).split(',')[1]
  await writeFile(new URL(`${type}.png`, OUT), Buffer.from(png, 'base64'))
  console.log(`fixtures/${type}.png`)
}
await browser.close()
if (errors.length) {
  console.error(errors)
  process.exit(1)
}
