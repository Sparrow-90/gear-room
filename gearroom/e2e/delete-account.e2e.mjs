// E2E for account deletion (GDPR): blocked by a loan (state D), member (A), sole admin hand-over (B), sole person + studio (C), person without a studio (onboarding).
// Run manually (not part of `npm test`): needs `npm run dev` on :5173 and local Supabase.
//   npm run e2e:delete-account
// Run it ONCE after `npx supabase db reset`: the scenarios use disjoint seed users (Piotrek in Studio A, Ania in Studio B,
// Bartek alone in his studio, Zosia without a studio) and permanently delete them, so a second run fails the precondition check.
// Env: PLAYWRIGHT_CORE, SHOTS_DIR (screenshots, default <tmp>/gearroom-e2e-delete-account), APP_URL.
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e-delete-account')
const PASSWORD = 'gearroom-dev'
const NOTICE = 'Konto zostało usunięte. Dziękujemy za korzystanie z Gear Room.'

let chromium
try {
  ;({ chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core'))
} catch {
  console.error('playwright-core not found. Set PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs (or install playwright-core).')
  process.exit(2)
}
mkdirSync(SHOTS, { recursive: true })

const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  .split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const sb = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })

// Precondition: fresh seed (the users still exist, nobody holds gear).
for (const email of ['piotrek@studio-a.test', 'ania@studio-b.test', 'bartek@bartek.test', 'zosia@nowa.test']) {
  const { error } = await sb().auth.signInWithPassword({ email, password: PASSWORD })
  if (error) { console.error(`Cannot sign in as ${email} (${error.message}). Run \`npx supabase db reset\` first.`); process.exit(2) }
}
{
  const c = sb()
  await c.auth.signInWithPassword({ email: 'mateusz@studio-a.test', password: PASSWORD })
  const loans = await c.from('loans').select('id').is('returned_at', null)
  if (loans.error || loans.data?.length !== 0) { console.error('Studio A has active loans. Run `npx supabase db reset` first.'); process.exit(2) }
}

const consoleErrors = []
const console403 = []
const logout403 = []
const failures = []
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let current = '-'

const account = (page) => page.getByRole('button', { name: 'Konto', exact: true })
async function newPage(label, { expectHttp400 = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    // Logging in as a deleted account legitimately makes the browser log one 400 from the auth endpoint.
    if (expectHttp400 && /status of 400/.test(m.text())) return
    if (/status of 403/.test(m.text())) { console403.push(`[${label}@${current}] ${m.text()}`); return }
    consoleErrors.push(`[${label}@${current}] ${m.text()}`)
  })
  // supabase-js still POSTs /auth/v1/logout after the RPC removed the auth user; the 403 is expected and logged once by the browser.
  // It is only tolerated when it matches such a response (checked at the end), any other 403 fails the run.
  page.on('response', (r) => { if (r.status() === 403 && /\/auth\/v1\/logout/.test(r.url())) logout403.push(label) })
  page.on('pageerror', (e) => consoleErrors.push(`[${label}@${current}] pageerror: ${e.message}`))
  return page
}
async function loginApp(page, email) {
  await page.goto(APP)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await account(page).waitFor({ timeout: 15000 })
  await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
}
// Desktop and phone (390 px) shots; the pause lets the dialog's open animation finish.
async function shot(page, name) {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${SHOTS}/${name}-${w}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(200)
}
const dialog = (page) => page.getByRole('dialog')
const row = (page, text) => page.getByRole('row').filter({ hasText: text })
const card = (page, code) => page.getByRole('region', { name: `Karta ${code}` })
const people = (page) => page.getByRole('list', { name: 'Osoby' })
const goTeam = async (page) => {
  await page.getByRole('button', { name: 'ZESPÓŁ' }).click()
  await people(page).waitFor({ timeout: 10000 })
}
async function openMenu(page, shotName) {
  await account(page).click()
  await page.getByRole('menuitem', { name: 'Usuń konto' }).waitFor()
  if (shotName) await shot(page, shotName)
}
async function openDeleteDialog(page, shotMenu) {
  await openMenu(page, shotMenu)
  await page.getByRole('menuitem', { name: 'Usuń konto' }).click()
  await dialog(page).waitFor()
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

await scenario('a member with a loan: blocked (D) -> Pokaż na liście -> return -> delete (A) -> admin sees anonymised history', async () => {
  const piotrek = await newPage('piotrek')
  await loginApp(piotrek, 'piotrek@studio-a.test')
  await piotrek.getByRole('button', { name: 'LISTA' }).click()
  await row(piotrek, 'Sony FX3').first().click()
  await card(piotrek, 'GR-0001').getByRole('button', { name: 'Pobierz', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź pobranie' }).click()
  await card(piotrek, 'GR-0001').getByRole('status').filter({ hasText: 'Pobrano.' }).waitFor({ timeout: 10000 })
  // Pick something else so "Pokaż na liście" has to select the held asset itself.
  await piotrek.getByRole('button', { name: 'AKTYWNOŚĆ' }).click()

  await openDeleteDialog(piotrek, 'menu-avatar')
  const d = dialog(piotrek)
  await d.getByText('Najpierw zwróć pobrany sprzęt').waitFor()
  await d.getByText(/GR-0001 · Sony FX3/).waitFor()
  if (await d.getByRole('textbox').count()) throw new Error('blocked dialog shows a confirm field')
  if (await d.getByRole('button', { name: /Usuń konto/ }).count()) throw new Error('blocked dialog offers deletion')
  await shot(piotrek, 'state-D-blocked')
  await d.getByRole('button', { name: 'Pokaż na liście' }).click()
  await d.waitFor({ state: 'detached' })
  await piotrek.getByRole('button', { name: 'LISTA' }).waitFor()
  await card(piotrek, 'GR-0001').waitFor({ timeout: 10000 })
  if ((await piotrek.getByRole('button', { name: 'LISTA' }).getAttribute('aria-pressed')) === 'false') throw new Error('LISTA is not the active view')

  await card(piotrek, 'GR-0001').getByRole('button', { name: 'Zwróć', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź zwrot' }).click()
  await dialog(piotrek).waitFor({ state: 'detached', timeout: 10000 })

  await openDeleteDialog(piotrek)
  const d2 = dialog(piotrek)
  if (await d2.getByText(/Rolę admina dostanie/).count()) throw new Error('member sees the admin hand-over notice')
  const del = d2.getByRole('button', { name: 'Usuń konto na zawsze' })
  if (!(await del.isDisabled())) throw new Error('delete enabled before typing USUŃ')
  await d2.getByRole('textbox').fill('usuń')
  if (!(await del.isDisabled())) throw new Error('delete enabled for a wrong-case word')
  await d2.getByRole('textbox').fill('USUŃ')
  await shot(piotrek, 'state-A-member')
  await del.click()
  await piotrek.getByRole('heading', { name: 'LOGOWANIE' }).waitFor({ timeout: 15000 })
  await piotrek.getByText(NOTICE).waitFor()
  await shot(piotrek, 'login-notice')

  const mateusz = await newPage('mateusz')
  await loginApp(mateusz, 'mateusz@studio-a.test')
  await mateusz.getByRole('button', { name: 'AKTYWNOŚĆ' }).click()
  await mateusz.getByText(/Usunięty użytkownik · zwrot · Sony FX3/).first().waitFor({ timeout: 10000 })
  await mateusz.getByText(/Usunięty użytkownik · pobranie · Sony FX3/).first().waitFor({ timeout: 5000 })
  if (await mateusz.getByText(/Piotrek/).count()) throw new Error('Piotrek still visible in the activity')
  await shot(mateusz, 'activity-after-delete')
  await goTeam(mateusz)
  if (await people(mateusz).getByText('Piotrek').count()) throw new Error('Piotrek still listed in ZESPÓŁ')
  await people(mateusz).getByText('Albert').first().waitFor()
})

await scenario('b sole admin hands over: notice names the longest-serving member, who then is admin', async () => {
  const ania = await newPage('ania')
  await loginApp(ania, 'ania@studio-b.test')
  await openDeleteDialog(ania, 'menu-avatar-admin')
  const d = dialog(ania)
  await d.getByText(/Jesteś jedynym adminem\. Rolę admina dostanie Ola/).waitFor()
  await d.getByRole('textbox').fill('USUŃ')
  await shot(ania, 'state-B-sole-admin')
  await d.getByRole('button', { name: 'Usuń konto na zawsze' }).click()
  await ania.getByRole('heading', { name: 'LOGOWANIE' }).waitFor({ timeout: 15000 })
  await ania.getByText(NOTICE).waitFor()

  const ola = await newPage('ola')
  await loginApp(ola, 'ola@studio-b.test')
  await goTeam(ola)
  await ola.getByRole('button', { name: '+ Zaproś osobę' }).waitFor({ timeout: 10000 })
  if (await people(ola).getByText('Ania').count()) throw new Error('Ania still listed in ZESPÓŁ')
})

await scenario('c sole person deletes the account together with the studio (confirm = studio name)', async () => {
  const bartek = await newPage('bartek')
  await loginApp(bartek, 'bartek@bartek.test')
  await openDeleteDialog(bartek, 'menu-avatar-sole')
  const d = dialog(bartek)
  await d.getByRole('heading', { name: 'USUŃ KONTO I STUDIO' }).waitFor()
  await d.getByText(/Jesteś jedyną osobą w studiu/).waitFor()
  const del = d.getByRole('button', { name: 'Usuń konto i studio' })
  await d.getByRole('textbox').fill('USUŃ')
  if (!(await del.isDisabled())) throw new Error('studio deletion enabled by the generic word')
  await shot(bartek, 'state-C-sole-person')
  await d.getByRole('textbox').fill('Bartek')
  await del.click()
  await bartek.getByRole('heading', { name: 'LOGOWANIE' }).waitFor({ timeout: 15000 })
  await bartek.getByText(NOTICE).waitFor()

  const again = await newPage('bartek-again', { expectHttp400: true })
  await again.goto(APP)
  await again.getByLabel('E-mail').fill('bartek@bartek.test')
  await again.getByLabel('Hasło').fill(PASSWORD)
  await again.getByRole('button', { name: 'Zaloguj się' }).click()
  await again.getByRole('alert').filter({ hasText: 'Nieprawidłowy e-mail lub hasło.' }).waitFor({ timeout: 10000 })
})

await scenario('d person without a studio deletes the account from the onboarding screen', async () => {
  const zosia = await newPage('zosia')
  await zosia.goto(APP)
  await zosia.getByLabel('E-mail').fill('zosia@nowa.test')
  await zosia.getByLabel('Hasło').fill(PASSWORD)
  await zosia.getByRole('button', { name: 'Zaloguj się' }).click()
  await zosia.getByRole('heading', { name: 'UTWÓRZ ORGANIZACJĘ' }).waitFor({ timeout: 15000 })
  await zosia.getByRole('button', { name: 'Usuń konto' }).click()
  const d = dialog(zosia)
  await d.getByRole('heading', { name: 'USUŃ KONTO', exact: true }).waitFor()
  if (await d.getByText(/studio|Najpierw zwróć/i).count()) throw new Error('no-studio dialog mentions a studio or loans')
  const del = d.getByRole('button', { name: 'Usuń konto na zawsze' })
  if (!(await del.isDisabled())) throw new Error('delete enabled before typing USUŃ')
  await d.getByRole('textbox').fill('USUŃ')
  await shot(zosia, 'state-no-studio')
  await del.click()
  await zosia.getByRole('heading', { name: 'LOGOWANIE' }).waitFor({ timeout: 15000 })
  await zosia.getByText(NOTICE).waitFor()

  const again = await newPage('zosia-again', { expectHttp400: true })
  await again.goto(APP)
  await again.getByLabel('E-mail').fill('zosia@nowa.test')
  await again.getByLabel('Hasło').fill(PASSWORD)
  await again.getByRole('button', { name: 'Zaloguj się' }).click()
  await again.getByRole('alert').filter({ hasText: 'Nieprawidłowy e-mail lub hasło.' }).waitFor({ timeout: 10000 })
})

await browser.close()
if (console403.length !== logout403.length) consoleErrors.push(...console403, `(403 console errors: ${console403.length}, logout 403 responses: ${logout403.length})`)
console.log(consoleErrors.length ? `\nConsole errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}` : '\nConsole errors: none')
console.log(`Screenshots: ${SHOTS}`)
if (failures.length || consoleErrors.length) {
  console.log(`\nFAILED: ${failures.join(', ') || '(console errors only)'}`)
  process.exit(1)
}
console.log('\nAll scenarios OK')
console.log('Reminder: run `npx supabase db reset` before the next E2E or `npm run db:test` (this run deleted seed users).')
