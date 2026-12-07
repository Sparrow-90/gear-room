// README screenshots (docs/screenshots/*.png) from the local seed (fictional Studio A data, no real accounts).
// Needs local Supabase with a fresh seed and the dev server on APP_URL (default http://localhost:5173):
//   npm run db:reset && npm run dev   # then, in another terminal:
//   npm run shots:readme
// Env: APP_URL, PLAYWRIGHT_CORE (path to playwright-core/index.mjs), OUT_DIR (default ../docs/screenshots).
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const OUT = process.env.OUT_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots')
// Seed account (gearroom/supabase/seed.sql) — local development only.
const EMAIL = 'mateusz@studio-a.test'
const PASSWORD = 'gearroom-dev'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1 })

const settle = (ms = 1200) => page.waitForTimeout(ms)
const tab = (name) => page.getByRole('button', { name, exact: true }).click()
const shot = async (name) => {
  await settle()
  await page.mouse.move(1399, 799) // no hover tooltip in the shot
  await settle(300)
  await page.screenshot({ path: join(OUT, `${name}.png`) })
  console.log('saved', name)
}

await page.goto(APP)
await page.getByLabel('E-mail').fill(EMAIL)
await page.getByLabel('Hasło').fill(PASSWORD)
await page.getByRole('button', { name: 'Zaloguj się' }).click()
await page.waitForSelector('canvas', { timeout: 30000 })
await settle(2500)

await shot('pokoj-3d')

await tab('LISTA')
await shot('lista')
await page.getByRole('row').filter({ hasText: 'Sony FX3' }).first().click()
await tab('EXPLORE')
await shot('karta-sprzetu')

await tab('ZESPÓŁ')
await shot('zespol')

await tab('AKTYWNOŚĆ')
await shot('aktywnosc')

await tab('EXPLORE')
await page.getByRole('button', { name: 'Zamknij panel' }).click().catch(() => {})
await page.getByRole('button', { name: 'Tryb budowy' }).click()
await shot('tryb-budowy')
await page.getByRole('button', { name: 'Anuluj' }).click()

await browser.close()
