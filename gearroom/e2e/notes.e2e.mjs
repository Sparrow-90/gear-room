// E2E for loan notes: Piotrek, Mateusz (admin) and Albert (member) in three browser contexts.
// Run manually (not part of `npm test`): needs `npm run dev` on :5173 (with .env.local) and local Supabase seeded.
//   npx supabase db reset && npm run e2e:notes
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs), SHOTS_DIR (screenshots dir), APP_URL.
// Side effects: FX3 and a second asset are checked out/returned by Piotrek. `npx supabase db reset` restores the seed.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e-notes')
const PASSWORD = 'gearroom-dev'
const NOTE = 'Dla Kasi ze Studia X'
const NOTE2 = 'Dla Kasi ze Studia X, do piątku, tel. 600 100 200'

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
const row = (page, text) => page.getByRole('row').filter({ hasText: text })
const card = (page, code) => page.getByRole('region', { name: `Karta ${code}` })
const dialog = (page) => page.getByRole('dialog')
const noteBlock = (page) => card(page, 'GR-0001').getByRole('group', { name: 'NOTATKA' })
async function openAsset(page, text) {
  await page.getByRole('button', { name: 'LISTA' }).click()
  await row(page, text).first().waitFor({ timeout: 10000 })
  await row(page, text).first().click()
}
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
const activityText = async (page) => {
  await page.getByRole('button', { name: 'AKTYWNOŚĆ' }).click()
  const list = page.locator('.activity')
  await list.waitFor({ timeout: 10000 })
  return list
}

const piotrek = await newPage('piotrek')
const mateusz = await newPage('mateusz')
const albert = await newPage('albert')
try {
  await Promise.all([login(piotrek, 'piotrek@studio-a.test'), login(mateusz, 'mateusz@studio-a.test'), login(albert, 'albert@studio-a.test')])
} catch (e) {
  console.error(`Setup failed: ${e.message}`)
  await browser.close()
  process.exit(1)
}

await scenario('1 Piotrek checks out FX3 with the note „Dla Kasi ze Studia X”', async () => {
  await openAsset(piotrek, 'Sony FX3')
  // Mateusz keeps the card open to watch it live (scenario 2).
  await openAsset(mateusz, 'Sony FX3')
  await card(mateusz, 'GR-0001').getByText('Dostępny').first().waitFor({ timeout: 10000 })
  await card(piotrek, 'GR-0001').getByRole('button', { name: 'Pobierz', exact: true }).click()
  const d = dialog(piotrek)
  await d.getByLabel('Notatka (opcjonalnie)').fill(NOTE)
  await d.getByText(`${NOTE.length} / 200`).waitFor({ timeout: 3000 })
  await piotrek.screenshot({ path: `${SHOTS}/notes-checkout-1440.png` })
  await d.getByRole('button', { name: 'Potwierdź pobranie' }).click()
  await noteBlock(piotrek).getByText(NOTE).waitFor({ timeout: 10000 })
  await piotrek.screenshot({ path: `${SHOTS}/notes-card-1440.png` })
})

await scenario('2 Mateusz (second window) sees the note in the card live, without reloading', async () => {
  let navs = 0
  mateusz.on('framenavigated', (f) => { if (f === mateusz.mainFrame()) navs++ })
  await noteBlock(mateusz).getByText(NOTE).waitFor({ timeout: 3000 })
  if (navs) throw new Error('the page was reloaded')
})

await scenario('3 Albert (member, not the borrower) sees the note but not „Edytuj notatkę”', async () => {
  await openAsset(albert, 'Sony FX3')
  await noteBlock(albert).getByText(NOTE).waitFor({ timeout: 10000 })
  if (await noteBlock(albert).getByRole('button', { name: /notatkę/ }).count()) throw new Error('Albert has a note button')
  // The admin does have it.
  await noteBlock(mateusz).getByRole('button', { name: 'Edytuj notatkę' }).waitFor({ timeout: 3000 })
})

await scenario('4 Piotrek changes the note: AKTYWNOŚĆ shows „Zmiana notatki” with the old and new text', async () => {
  await noteBlock(piotrek).getByRole('button', { name: 'Edytuj notatkę' }).click()
  const d = dialog(piotrek)
  await d.getByRole('heading', { name: /^NOTATKA · / }).waitFor({ timeout: 5000 })
  await d.getByLabel('Notatka', { exact: true }).fill(NOTE2)
  await piotrek.screenshot({ path: `${SHOTS}/notes-dialog-1440.png` })
  await d.getByRole('button', { name: 'Zapisz' }).click()
  await d.waitFor({ state: 'detached', timeout: 10000 })
  await noteBlock(piotrek).getByText(NOTE2).waitFor({ timeout: 10000 })
  const list = await activityText(piotrek)
  const item = list.getByRole('listitem').filter({ hasText: 'Zmiana notatki' }).first()
  await item.waitFor({ timeout: 10000 })
  await item.locator('del', { hasText: NOTE }).waitFor({ timeout: 3000 })
  await item.getByText(NOTE2).last().waitFor({ timeout: 3000 })
  await list.getByRole('listitem').filter({ hasText: 'Pobranie' }).first().getByText(NOTE).waitFor({ timeout: 3000 })
  await piotrek.screenshot({ path: `${SHOTS}/notes-activity-1440.png` })
})

await scenario('5 Mateusz (admin) removes the note: „Usunięcie notatki” and „Brak notatki.” in the card', async () => {
  await noteBlock(mateusz).getByText(NOTE2).waitFor({ timeout: 5000 })
  await noteBlock(mateusz).getByRole('button', { name: 'Edytuj notatkę' }).click()
  const d = dialog(mateusz)
  await d.getByLabel('Notatka', { exact: true }).fill('')
  await d.getByRole('button', { name: 'Zapisz' }).click()
  await d.waitFor({ state: 'detached', timeout: 10000 })
  await noteBlock(mateusz).getByText('Brak notatki.').waitFor({ timeout: 10000 })
  const list = await activityText(mateusz)
  const item = list.getByRole('listitem').filter({ hasText: 'Usunięcie notatki' }).first()
  await item.waitFor({ timeout: 10000 })
  await item.locator('del', { hasText: NOTE2 }).waitFor({ timeout: 3000 })
  // Put a note back for the Team screenshot, then continue.
  await openAsset(mateusz, 'Sony FX3')
  await noteBlock(mateusz).getByRole('button', { name: 'Dodaj notatkę' }).click()
  await dialog(mateusz).getByLabel('Notatka', { exact: true }).fill(NOTE)
  await dialog(mateusz).getByRole('button', { name: 'Zapisz' }).click()
  await dialog(mateusz).waitFor({ state: 'detached', timeout: 10000 })
  await noteBlock(mateusz).getByText(NOTE).waitFor({ timeout: 10000 })
  const list2 = await activityText(mateusz)
  await list2.getByRole('listitem').filter({ hasText: 'Dodanie notatki' }).first().waitFor({ timeout: 10000 })
  await mateusz.getByRole('button', { name: 'ZESPÓŁ' }).click()
  const people = mateusz.getByRole('list', { name: 'Osoby' })
  await people.getByRole('button', { name: /^Piotrek/ }).click()
  await mateusz.getByText('MA TERAZ').waitFor({ timeout: 10000 })
  await mateusz.getByText(NOTE).first().waitFor({ timeout: 5000 })
  await mateusz.screenshot({ path: `${SHOTS}/notes-team-1440.png` })
})

await scenario('6 Piotrek returns FX3: the card has no note block, history keeps the note events', async () => {
  await openAsset(piotrek, 'Sony FX3')
  await card(piotrek, 'GR-0001').getByRole('button', { name: 'Zwróć', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź zwrot' }).click()
  await dialog(piotrek).waitFor({ state: 'detached', timeout: 10000 })
  await card(piotrek, 'GR-0001').getByText('Dostępny').first().waitFor({ timeout: 10000 })
  if (await noteBlock(piotrek).count()) throw new Error('note block still shown after the return')
  const list = await activityText(piotrek)
  for (const label of ['Dodanie notatki', 'Zmiana notatki', 'Usunięcie notatki']) {
    if (!(await list.getByRole('listitem').filter({ hasText: label }).count())) throw new Error(`history lost „${label}”`)
  }
})

await scenario('7 a checkout without a note is still one click on „Potwierdź pobranie”', async () => {
  await openAsset(piotrek, 'Sony FX3')
  await card(piotrek, 'GR-0001').getByRole('button', { name: 'Pobierz', exact: true }).click()
  const d = dialog(piotrek)
  const confirm = d.getByRole('button', { name: 'Potwierdź pobranie' })
  if (!(await confirm.isEnabled())) throw new Error('confirm disabled with an empty note')
  await confirm.click()
  await d.waitFor({ state: 'detached', timeout: 10000 })
  await card(piotrek, 'GR-0001').getByText('Pobrany').first().waitFor({ timeout: 10000 })
  await noteBlock(piotrek).getByText('Brak notatki.').waitFor({ timeout: 5000 })
})

await browser.close()
console.log(consoleErrors.length ? `\nConsole errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}` : '\nConsole errors: none')
console.log('\nReminder: `npx supabase db reset` restores the seed.')
if (failures.length || consoleErrors.length) {
  console.log(`\nFAILED: ${failures.join(', ') || '(console errors only)'}`)
  process.exit(1)
}
console.log('\nAll scenarios OK')
