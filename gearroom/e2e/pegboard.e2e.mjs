// E2E for the pegboard, cable and hanging headphones (P3c): admin builds a pegboard, adds a cable and headphones on pegs,
// a member checks the headphones out and returns them.
// Run manually (not part of `npm test`): needs `npm run dev` on :5173 (with .env.local) and local Supabase seeded.
//   npx supabase db reset && npm run e2e:pegboard
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs), SHOTS_DIR (screenshots dir), APP_URL.
// Side effects: adds a pegboard, "Kabel E2E" and "Słuchawki E2E". `npx supabase db reset` restores the seed.
// Scenario 1 uses the module library (the pegboard lands on the first free wall spot) instead of a canvas drag: the
// wall snapping itself is covered by unit tests; here we check the pegboard is placed on a wall (no NOT_ON_WALL issue)
// and the layout saves.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e-pegboard')
const PASSWORD = 'gearroom-dev'
const CABLE = 'Kabel E2E'
const PHONES = 'Słuchawki E2E'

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
const panel = (page) => page.getByRole('region', { name: 'Panel modułu' })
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
const slotGroups = (page) => dialog(page).getByLabel('Miejsce').evaluate((sel) =>
  [...sel.querySelectorAll('optgroup')].map((g) => ({ label: g.label, n: [...g.querySelectorAll('option')].filter((o) => !o.disabled).length })).filter((g) => g.n > 0))
// First free option of the pegboard group in the open add-asset dialog.
const firstPegSlot = (page) => dialog(page).getByLabel('Miejsce').evaluate((sel) => {
  const g = [...sel.querySelectorAll('optgroup')].find((x) => /TABLICA/i.test(x.label))
  const o = g && [...g.querySelectorAll('option')].find((x) => x.value && !x.disabled)
  return o ? o.value : null
})
async function addOnPeg(page, name, kind) {
  await page.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  const d = dialog(page)
  await d.getByLabel('Nazwa').fill(name)
  await d.getByLabel('Rodzaj').selectOption({ label: kind })
  const val = await firstPegSlot(page)
  if (!val) throw new Error(`${kind}: no free peg offered`)
  await d.getByLabel('Miejsce').selectOption(val)
  await d.getByRole('button', { name: 'Dodaj sprzęt' }).click()
  await row(page, name).waitFor({ timeout: 10000 })
}

const mateusz = await newPage('mateusz')
const piotrek = await newPage('piotrek')
try {
  await Promise.all([login(mateusz, 'mateusz@studio-a.test'), login(piotrek, 'piotrek@studio-a.test')])
} catch (e) {
  console.error(`Setup failed: ${e.message}`)
  await browser.close()
  process.exit(1)
}

await scenario('1 admin adds a pegboard in build mode: it stands on a wall (no NOT_ON_WALL), layout saves', async () => {
  await enterBuild(mateusz)
  await library(mateusz).getByRole('button', { name: 'Dodaj tablicę', exact: true }).click()
  await panel(mateusz).getByRole('button', { name: 'Przenieś na kolejną ścianę' }).waitFor({ timeout: 5000 })
  await mateusz.waitForTimeout(500)
  if (await mateusz.getByText(/musi wisieć na tylnej albo lewej ścianie\./).count()) throw new Error('NOT_ON_WALL issue shown')
  await shots(mateusz, 'build-pegboard-selected')
  await cameraGroup(mateusz).getByRole('button', { name: /^Zapisz układ/ }).click()
  await toolbar(mateusz).waitFor({ state: 'detached', timeout: 15000 })
})

await scenario('2 admin adds a „Kabel”: the slot list offers the pegboard pegs, the cable goes on a peg', async () => {
  await goList(mateusz)
  await mateusz.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  const d = dialog(mateusz)
  await d.getByLabel('Rodzaj').selectOption({ label: 'Kabel' })
  const groups = await slotGroups(mateusz)
  const peg = groups.find((g) => /TABLICA/i.test(g.label))
  if (!peg || peg.n !== 8) throw new Error(`unexpected slot groups: ${JSON.stringify(groups)}`)
  await d.getByRole('button', { name: 'Anuluj' }).click()
  await d.waitFor({ state: 'detached', timeout: 5000 })
  await addOnPeg(mateusz, CABLE, 'Kabel')
  await mateusz.locator('tr.list-table__group').filter({ hasText: /Kabel, sztuk: 1/ }).waitFor({ timeout: 5000 })
  await shots(mateusz, 'list-cable')
})

await scenario('3 a tripod, camera, light stand and accessory cannot go on the pegboard: no pegs are offered', async () => {
  await mateusz.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  const d = dialog(mateusz)
  for (const label of ['Kamera', 'Statyw oświetleniowy', 'Statyw', 'Akcesoria']) {
    await d.getByLabel('Rodzaj').selectOption({ label })
    const groups = await slotGroups(mateusz)
    if (groups.some((g) => /TABLICA/i.test(g.label))) throw new Error(`${label}: pegboard offered (${groups.map((g) => g.label).join(', ')})`)
  }
  await d.getByLabel('Rodzaj').selectOption({ label: 'Słuchawki' })
  if (!(await slotGroups(mateusz)).some((g) => /TABLICA/i.test(g.label))) throw new Error('headphones: pegs not offered')
  await d.getByRole('button', { name: 'Anuluj' }).click()
  await d.waitFor({ state: 'detached', timeout: 5000 })
})

await scenario('4 admin hangs headphones on a peg: listed in the Słuchawki group, still there after reload', async () => {
  await addOnPeg(mateusz, PHONES, 'Słuchawki')
  await mateusz.reload()
  await mateusz.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await goList(mateusz)
  await row(mateusz, PHONES).waitFor({ timeout: 10000 })
  await row(mateusz, CABLE).waitFor({ timeout: 10000 })
  const slot = (await row(mateusz, PHONES).locator('td').nth(3).innerText()).trim()
  if (!slot || slot === '—') throw new Error('the headphones lost their slot')
  await mateusz.getByRole('button', { name: 'EXPLORE' }).click()
  await mateusz.waitForTimeout(1500)
  await shots(mateusz, 'scene-pegboard')
})

await scenario('5 member (Piotrek) checks out and returns the headphones from the pegboard', async () => {
  await goList(piotrek)
  await row(piotrek, PHONES).first().click()
  const c = piotrek.getByRole('region', { name: /^Karta GR-/ })
  await c.getByRole('button', { name: 'Pobierz', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź pobranie' }).click()
  await dialog(piotrek).waitFor({ state: 'detached', timeout: 10000 })
  await c.getByText('Pobrany').first().waitFor({ timeout: 10000 })
  await c.getByRole('button', { name: 'Zwróć', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź zwrot' }).click()
  await dialog(piotrek).waitFor({ state: 'detached', timeout: 10000 })
  await c.getByText('Dostępny').first().waitFor({ timeout: 10000 })
})

await browser.close()
console.log(consoleErrors.length ? `\nConsole errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}` : '\nConsole errors: none')
console.log('\nReminder: `npx supabase db reset` restores the seed.')
if (failures.length || consoleErrors.length) {
  console.log(`\nFAILED: ${failures.join(', ') || '(console errors only)'}`)
  process.exit(1)
}
console.log('\nAll scenarios OK')
