// E2E for the stand box and the tripod (P3d): admin builds a stand box, adds a tripod in a box slot (shelves are greyed
// out for it, the box slots are greyed out for a camera), a member checks the tripod out and returns it.
// Run manually (not part of `npm test`): needs `npm run dev` on :5173 (with .env.local) and local Supabase seeded.
//   npx supabase db reset && npm run e2e:standbox
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs), SHOTS_DIR (screenshots dir), APP_URL.
// Side effects: adds a stand box and "Statyw E2E". `npx supabase db reset` restores the seed.
// Scenario 1 uses the module library (the box lands on the first free floor spot) instead of a canvas drag. The add form
// opened from a 3D slot click is covered by unit tests (AssetFormDialog.test.tsx); here the form is opened from the list.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e-standbox')
const PASSWORD = 'gearroom-dev'
const STAND = 'Statyw E2E'

let chromium
try {
  ;({ chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core'))
} catch {
  console.error('playwright-core not found. Set PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs (or install playwright-core).')
  process.exit(2)
}
mkdirSync(SHOTS, { recursive: true })

const consoleErrors = []
const failures = []
let current = '-'
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

async function newPage(label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${label}@${current}] ${m.text()}`) })
  page.on('pageerror', (e) => consoleErrors.push(`[${label}@${current}] pageerror: ${e.message}`))
  return page
}
async function login(page, email) {
  await page.goto(APP)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
}
async function shots(page, name) {
  for (const [w, h] of [[1440, 900], [375, 812]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${SHOTS}/${name}-${w}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
}
const row = (page, text) => page.getByRole('row').filter({ hasText: text })
const dialog = (page) => page.getByRole('dialog')
const cameraGroup = (page) => page.getByRole('group', { name: 'Kamera' })
const toolbar = (page) => page.getByRole('toolbar', { name: 'Tryb budowy' })
const library = (page) => page.getByRole('group', { name: 'Dodaj moduł' })
const goList = (page) => page.getByRole('button', { name: 'LISTA' }).click()
async function scenario(name, fn) {
  current = name.split(' ')[0]
  try {
    await fn()
    console.log(`OK    ${name}`)
  } catch (e) {
    failures.push(name)
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n')[0]}`)
  }
}
async function enterBuild(page) {
  await page.getByRole('button', { name: 'EXPLORE' }).click()
  await cameraGroup(page).getByRole('button', { name: 'Tryb budowy' }).click()
  await toolbar(page).waitFor({ timeout: 10000 })
}
// Per module group: enabled and disabled option counts of the slot select in the open dialog.
const slotGroups = (page) => dialog(page).getByLabel('Miejsce').evaluate((sel) =>
  [...sel.querySelectorAll('optgroup')].map((g) => {
    const opts = [...g.querySelectorAll('option')]
    return { label: g.label, enabled: opts.filter((o) => !o.disabled).length, disabled: opts.filter((o) => o.disabled).length, first: (opts.find((o) => !o.disabled) ?? {}).value ?? null }
  }))
const card = (page) => page.getByRole('region', { name: /^Karta GR-/ })
const mateusz = await newPage('mateusz')
const piotrek = await newPage('piotrek')
try {
  await Promise.all([login(mateusz, 'mateusz@studio-a.test'), login(piotrek, 'piotrek@studio-a.test')])
} catch (e) {
  console.error(`Setup failed: ${e.message}`)
  await browser.close()
  process.exit(1)
}

await scenario('1 admin adds a stand box in build mode: it stands on the floor (no wall needed), layout saves', async () => {
  await enterBuild(mateusz)
  await library(mateusz).getByRole('button', { name: 'Dodaj box', exact: true }).click()
  await mateusz.waitForTimeout(500)
  if (await mateusz.getByText(/musi wisieć na tylnej albo lewej ścianie\./).count()) throw new Error('NOT_ON_WALL issue shown for the box')
  await shots(mateusz, 'build-standbox-selected')
  await cameraGroup(mateusz).getByRole('button', { name: /^Zapisz układ/ }).click()
  await toolbar(mateusz).waitFor({ state: 'detached', timeout: 15000 })
})

await scenario('2 form with „Statyw”: box slots are enabled, shelf slots are greyed out', async () => {
  await goList(mateusz)
  await mateusz.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  const d = dialog(mateusz)
  await d.getByLabel('Nazwa').fill(STAND)
  await d.getByLabel('Rodzaj').selectOption({ label: 'Statyw' })
  const groups = await slotGroups(mateusz)
  const box = groups.find((g) => /BOX/i.test(g.label))
  if (!box || box.enabled !== 8) throw new Error(`box slots not all enabled: ${JSON.stringify(groups)}`)
  const shelf = groups.find((g) => /REGAŁ/i.test(g.label))
  if (!shelf || shelf.enabled !== 0 || shelf.disabled < 1) throw new Error(`shelf slots not greyed out: ${JSON.stringify(groups)}`)
  await shots(mateusz, 'form-tripod')
  await d.getByLabel('Miejsce').selectOption(box.first)
  await d.getByRole('button', { name: 'Dodaj sprzęt' }).click()
  await row(mateusz, STAND).waitFor({ timeout: 10000 })
  await mateusz.locator('tr.list-table__group').filter({ hasText: /Statyw, sztuk: 1/ }).waitFor({ timeout: 5000 })
})

await scenario('3 form with „Kamera”: the box slots are greyed out, shelves stay enabled', async () => {
  await mateusz.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  const d = dialog(mateusz)
  await d.getByLabel('Rodzaj').selectOption({ label: 'Kamera' })
  const groups = await slotGroups(mateusz)
  const box = groups.find((g) => /BOX/i.test(g.label))
  if (!box || box.enabled !== 0 || box.disabled < 1) throw new Error(`box slots not greyed out for a camera: ${JSON.stringify(groups)}`)
  if (!groups.some((g) => /REGAŁ/i.test(g.label) && g.enabled > 0)) throw new Error('no enabled shelf slot for a camera')
  await d.getByRole('button', { name: 'Anuluj' }).click()
  await d.waitFor({ state: 'detached', timeout: 5000 })
})

await scenario('4 member (Piotrek) checks out and returns the tripod', async () => {
  await goList(piotrek)
  await row(piotrek, STAND).first().click()
  const c = card(piotrek)
  await c.getByRole('button', { name: 'Pobierz', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź pobranie' }).click()
  await dialog(piotrek).waitFor({ state: 'detached', timeout: 10000 })
  await c.getByText('Pobrany').first().waitFor({ timeout: 10000 })
  await c.getByRole('button', { name: 'Zwróć', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź zwrot' }).click()
  await dialog(piotrek).waitFor({ state: 'detached', timeout: 10000 })
  await c.getByText('Dostępny').first().waitFor({ timeout: 10000 })
})

await scenario('5 after a reload the tripod is still in the box (scene + list)', async () => {
  await mateusz.reload()
  await mateusz.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await goList(mateusz)
  await row(mateusz, STAND).waitFor({ timeout: 10000 })
  const slot = (await row(mateusz, STAND).locator('td').nth(3).innerText()).trim()
  if (!slot || slot === '—') throw new Error('the tripod lost its slot')
  await mateusz.getByRole('button', { name: 'EXPLORE' }).click()
  await mateusz.waitForTimeout(1500)
  await shots(mateusz, 'scene-standbox')
})

await browser.close()
console.log(consoleErrors.length ? `\nConsole errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}` : '\nConsole errors: none')
console.log('\nReminder: `npx supabase db reset` restores the seed.')
if (failures.length || consoleErrors.length) {
  console.log(`\nFAILED: ${failures.join(', ') || '(console errors only)'}`)
  process.exit(1)
}
console.log('\nAll scenarios OK')
