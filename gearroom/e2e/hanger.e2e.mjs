// E2E for the wall hanger and the light stand (P3b): admin builds a hanger, adds a stand, a member checks it out.
// Run manually (not part of `npm test`): needs `npm run dev` on :5173 (with .env.local) and local Supabase seeded.
//   npx supabase db reset && npm run e2e:hanger
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs), SHOTS_DIR (screenshots dir), APP_URL.
// Side effects: adds a hanger and "Statyw E2E". `npx supabase db reset` restores the seed.
// Scenario 1 uses the module library (the hanger lands on the first free wall spot) instead of a canvas drag: the
// wall snapping itself is covered by unit tests; here we check the hanger is placed on a wall (no NOT_ON_WALL issue),
// can be moved to the other wall, and the layout saves and persists.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e-hanger')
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
const card = (page, code) => page.getByRole('region', { name: `Karta ${code}` })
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
const hangerButton = (page) => panel(page).getByRole('list', { name: 'Moduły w układzie' }).getByRole('button', { name: /Wieszak/ })

const mateusz = await newPage('mateusz')
const piotrek = await newPage('piotrek')
try {
  await Promise.all([login(mateusz, 'mateusz@studio-a.test'), login(piotrek, 'piotrek@studio-a.test')])
} catch (e) {
  console.error(`Setup failed: ${e.message}`)
  await browser.close()
  process.exit(1)
}

await scenario('1 admin adds a hanger in build mode: it stands on a wall, can move to the other wall, layout saves', async () => {
  await enterBuild(mateusz)
  await library(mateusz).getByRole('button', { name: 'Dodaj wieszak', exact: true }).click()
  // A freshly added module is selected right away, so its panel is already open.
  const move = panel(mateusz).getByRole('button', { name: 'Przenieś na kolejną ścianę' })
  await move.waitFor({ timeout: 5000 })
  await mateusz.waitForTimeout(500)
  const noIssue = async () => {
    if (await mateusz.getByText(/musi wisieć na tylnej albo lewej ścianie\./).count()) throw new Error('NOT_ON_WALL issue shown')
  }
  await noIssue()
  await shots(mateusz, 'build-hanger-selected')
  await move.click()
  await mateusz.waitForTimeout(300)
  await noIssue()
  await move.click()
  await mateusz.waitForTimeout(300)
  await noIssue()
  await cameraGroup(mateusz).getByRole('button', { name: /^Zapisz układ/ }).click()
  await toolbar(mateusz).waitFor({ state: 'detached', timeout: 15000 })
})

await scenario('2 admin adds a „Statyw oświetleniowy”: the slot list offers only hanger hooks', async () => {
  await goList(mateusz)
  await mateusz.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  const d = dialog(mateusz)
  await d.getByLabel('Nazwa').fill(STAND)
  await d.getByLabel('Rodzaj').selectOption({ label: 'Statyw oświetleniowy' })
  const groups = await d.getByLabel('Miejsce').evaluate((sel) => [...sel.querySelectorAll('optgroup')].map((g) => ({ label: g.label, n: [...g.querySelectorAll('option')].filter((o) => !o.disabled).length })).filter((g) => g.n > 0))
  if (groups.length !== 1 || !/Wieszak/.test(groups[0].label) || groups[0].n !== 6) throw new Error(`unexpected slot groups: ${JSON.stringify(groups)}`)
  await shots(mateusz, 'form-stand')
  await d.getByRole('button', { name: 'Dodaj sprzęt' }).click()
  await row(mateusz, STAND).waitFor({ timeout: 10000 })
  await mateusz.locator('tr.list-table__group').filter({ hasText: /Statyw oświetleniowy, sztuk: 1/ }).waitFor({ timeout: 5000 })
})

await scenario('3 a camera cannot be put on a hanger hook: hooks are not offered for other categories', async () => {
  await mateusz.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  const d = dialog(mateusz)
  for (const label of ['Kamera', 'Słuchawki']) {
    await d.getByLabel('Rodzaj').selectOption({ label })
    const groups = await d.getByLabel('Miejsce').evaluate((sel) => [...sel.querySelectorAll('optgroup')].filter((g) => [...g.querySelectorAll('option')].some((o) => !o.disabled)).map((g) => g.label))
    if (groups.some((g) => /Wieszak/.test(g))) throw new Error(`${label}: hanger offered (${groups.join(', ')})`)
    if (!groups.length) throw new Error(`${label}: no slots at all`)
  }
  await d.getByRole('button', { name: 'Anuluj' }).click()
  await d.waitFor({ state: 'detached', timeout: 5000 })
})

await scenario('4 member (Piotrek) checks out and returns the stand', async () => {
  await goList(piotrek)
  await row(piotrek, STAND).first().click()
  const c = card(piotrek, 'GR-0004')
  await c.getByRole('button', { name: 'Pobierz', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź pobranie' }).click()
  await dialog(piotrek).waitFor({ state: 'detached', timeout: 10000 })
  await c.getByText('Pobrany').first().waitFor({ timeout: 10000 })
  await c.getByRole('button', { name: 'Zwróć', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź zwrot' }).click()
  await dialog(piotrek).waitFor({ state: 'detached', timeout: 10000 })
  await c.getByText('Dostępny').first().waitFor({ timeout: 10000 })
})

await scenario('5 after a reload the stand is still on the hanger (scene + list)', async () => {
  await mateusz.reload()
  await mateusz.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await goList(mateusz)
  await row(mateusz, STAND).waitFor({ timeout: 10000 })
  const slot = (await row(mateusz, STAND).locator('td').nth(3).innerText()).trim()
  if (!slot || slot === '—') throw new Error('the stand lost its slot')
  await mateusz.locator('tr.list-table__group').filter({ hasText: /Statyw oświetleniowy, sztuk: 1/ }).waitFor({ timeout: 5000 })
  await mateusz.getByRole('button', { name: 'EXPLORE' }).click()
  await mateusz.waitForTimeout(1500)
  await shots(mateusz, 'scene-hanger-stand')
})

await scenario('6 removing a hanger that holds a stand is blocked and explained', async () => {
  await enterBuild(mateusz)
  await hangerButton(mateusz).click()
  await panel(mateusz).getByRole('button', { name: 'Usuń moduł' }).click()
  await mateusz.getByText(/Nie można usunąć .*najpierw przenieś/).first().waitFor({ timeout: 5000 })
  await mateusz.getByText(new RegExp(STAND)).first().waitFor({ timeout: 3000 })
  const save = cameraGroup(mateusz).getByRole('button', { name: /^Zapisz układ/ })
  if (await save.isEnabled()) {
    await save.click()
    await mateusz.waitForTimeout(1500)
    if (!(await toolbar(mateusz).count())) throw new Error('layout with the removed hanger was saved')
  }
  await mateusz.screenshot({ path: `${SHOTS}/build-remove-blocked-1440.png` })
  await mateusz.reload()
  await mateusz.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await goList(mateusz)
  await row(mateusz, STAND).waitFor({ timeout: 10000 })
})

await browser.close()
console.log(consoleErrors.length ? `\nConsole errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}` : '\nConsole errors: none')
console.log('\nReminder: `npx supabase db reset` restores the seed.')
if (failures.length || consoleErrors.length) {
  console.log(`\nFAILED: ${failures.join(', ') || '(console errors only)'}`)
  process.exit(1)
}
console.log('\nAll scenarios OK')
