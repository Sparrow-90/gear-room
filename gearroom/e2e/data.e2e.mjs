// E2E for shared room data: several users and organisations against the real local Supabase.
// Run manually (not part of `npm test`): needs `npm run dev` on :5173 (with .env.local) and local Supabase seeded.
//   npx supabase db reset && npm run e2e:data
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs), SHOTS_DIR (screenshots dir), APP_URL.
// Side effects: writes data (FX3 loan + issue, a new cabinet, "Lampa E2E"). `npx supabase db reset` restores the seed.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e-data')
const PASSWORD = 'gearroom-dev'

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

// Seed precondition: Studio A must have exactly 3 assets.
{
  const c = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
  const { error: se } = await c.auth.signInWithPassword({ email: 'mateusz@studio-a.test', password: PASSWORD })
  if (se) { console.error(`Cannot sign in as Mateusz (${se.message}). Run \`npx supabase db reset\` first.`); process.exit(2) }
  const { data, error } = await c.from('assets').select('id')
  if (error || data?.length !== 3) {
    console.error(`Studio A should have exactly 3 assets (has ${data?.length ?? '?'}). Run \`npx supabase db reset\` first.`)
    process.exit(2)
  }
}

const consoleErrors = []
const failures = []
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const contexts = []
let current = '-'


// Signing out lives in the menu under the avatar.
const account = (page) => page.getByRole('button', { name: 'Konto', exact: true })
const signOut = async (page) => {
  await account(page).click()
  await page.getByRole('menuitem', { name: 'Wyloguj' }).click()
}
async function newPage(label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  contexts.push(ctx)
  const page = await ctx.newPage()
  // Every console error and page error fails the run (no whitelist).
  const record = (text) => consoleErrors.push(`[${label}@${current}] ${text}`)
  page.on('console', (m) => { if (m.type() === 'error') record(m.text()) })
  page.on('pageerror', (e) => record(`pageerror: ${e.message}`))
  return page
}

async function shots(page, name) {
  for (const [w, h] of [[1440, 900], [375, 812]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${SHOTS}/${name}-${w}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
}

async function login(page, email) {
  await page.goto(APP)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await account(page).waitFor({ timeout: 15000 })
  await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
}
const goList = (page) => page.getByRole('button', { name: 'LISTA' }).click()
/** Asset rows only: the per-category group header rows are `tr.list-table__group`. */
const assetRows = (page) => page.locator('tbody tr:not(.list-table__group)')
const row = (page, text) => page.getByRole('row').filter({ hasText: text })
const card = (page, code) => page.getByRole('region', { name: `Karta ${code}` })
const dialog = (page) => page.getByRole('dialog')

async function openAsset(page, text) {
  await goList(page)
  await row(page, text).first().waitFor({ timeout: 10000 })
  await row(page, text).first().click()
}
async function checkout(page, text, code) {
  await openAsset(page, text)
  await card(page, code).getByRole('button', { name: 'Pobierz', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Potwierdź pobranie' }).click()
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

// The UI shows digit ranges with a non-breaking hyphen (src/ui/displayName.ts: „24‑70”), so every check matches both
// spellings: a leak shown as „24‑70” must still be caught.
const shown = (n) => n.replace(/(\d)-(?=\d)/g, '$1\u2011')
const STUDIO_A_NAMES = ['Sony FX3', 'Sony FE 24-70 GM II', 'Rode NTG5', 'Regał A', 'Mateusz', 'Piotrek', 'Albert'].flatMap((n) => [...new Set([n, shown(n)])])
let mateusz, albert, albertStale, piotrek

await scenario('1 Mateusz sees Regał A and 3 devices, no transitional banner', async () => {
  mateusz = await newPage('mateusz')
  await login(mateusz, 'mateusz@studio-a.test')
  await goList(mateusz)
  for (const n of ['Sony FX3', 'Sony FE 24-70 GM II', 'Rode NTG5']) await row(mateusz, shown(n)).first().waitFor({ timeout: 10000 })
  if ((await assetRows(mateusz).count()) !== 3) throw new Error('expected 3 asset rows')
  // The module label is offered in the slot picker of the add-asset dialog.
  await mateusz.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  await dialog(mateusz).locator('optgroup[label="REGAŁ A"]').waitFor({ state: 'attached', timeout: 5000 })
  await dialog(mateusz).getByRole('button', { name: 'Anuluj' }).click()
  if (await mateusz.getByText(/Tryb przejściowy/).count()) throw new Error('transitional banner still present')
  await shots(mateusz, 'a-studio-a')
  // Two Albert windows open the FX3 checkout now (before Piotrek's), for scenario 3:
  // - `albert` is live (Realtime): his dialog must react to Piotrek's checkout;
  // - `albertStale` has its Realtime WebSocket blocked (routeWebSocket without a server), so his view really stays stale
  //   and confirming exercises the server's NOT_AVAILABLE and the refresh after it.
  albert = await newPage('albert')
  albertStale = await newPage('albert-stale')
  await albertStale.routeWebSocket(/\/realtime\/v1\/websocket/, () => {})
  for (const p of [albert, albertStale]) {
    await login(p, 'albert@studio-a.test')
    await goList(p)
    await row(p, 'Sony FX3').first().waitFor()
    await row(p, 'Sony FX3').getByText('Dostępny').waitFor()
    await openAsset(p, 'Sony FX3')
    await card(p, 'GR-0001').getByRole('button', { name: 'Pobierz', exact: true }).click()
    await dialog(p).getByRole('button', { name: 'Potwierdź pobranie' }).waitFor()
  }
  await albert.locator('.topbar__live-dot[data-live="live"]').waitFor({ timeout: 15000 })
})

await scenario('2 Piotrek checks out FX3, Mateusz sees it after refresh', async () => {
  piotrek = await newPage('piotrek')
  await login(piotrek, 'piotrek@studio-a.test')
  await checkout(piotrek, 'Sony FX3', 'GR-0001')
  await card(piotrek, 'GR-0001').getByRole('status').filter({ hasText: 'Pobrano.' }).waitFor({ timeout: 10000 })
  await mateusz.reload()
  await mateusz.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await openAsset(mateusz, 'Sony FX3')
  const c = card(mateusz, 'GR-0001')
  await c.getByText('Pobrany').first().waitFor({ timeout: 10000 })
  await c.getByText('Piotrek').first().waitFor({ timeout: 5000 })
})

await scenario('3 FX3 taken while Albert\'s checkout dialog is open: live notice and disabled confirm; a stale view gets NOT_AVAILABLE and refreshes', async () => {
  // Live window: the dialog reacts to Piotrek's checkout (scenario 2) without any click.
  await dialog(albert).getByRole('status').filter({ hasText: 'Ktoś właśnie zmienił stan tego sprzętu.' }).waitFor({ timeout: 10000 })
  if (await dialog(albert).getByRole('button', { name: 'Potwierdź pobranie' }).isEnabled()) throw new Error('confirm still enabled')
  await dialog(albert).getByRole('button', { name: 'Anuluj' }).click()
  await row(albert, 'Sony FX3').getByText('Pobrany').waitFor({ timeout: 10000 })
  // Stale window (no Realtime): still shows FX3 available, confirming hits the server's NOT_AVAILABLE, then the refresh.
  if (!(await row(albertStale, 'Sony FX3').getByText('Dostępny').isVisible())) throw new Error('the stale view was refreshed before the confirm')
  await dialog(albertStale).getByRole('button', { name: 'Potwierdź pobranie' }).click()
  await dialog(albertStale).getByRole('alert').filter({ hasText: 'Ten sprzęt nie jest teraz dostępny.' }).waitFor({ timeout: 10000 })
  await dialog(albertStale).getByRole('button', { name: 'Anuluj' }).click()
  await row(albertStale, 'Sony FX3').getByText('Pobrany').waitFor({ timeout: 10000 })
  await card(albertStale, 'GR-0001').getByText('Piotrek').first().waitFor({ timeout: 5000 })
})

await scenario('4 Ania sees only her own cabinet and 2 devices', async () => {
  const ania = await newPage('ania')
  await login(ania, 'ania@studio-b.test')
  await goList(ania)
  if ((await assetRows(ania).count()) !== 2) throw new Error('expected 2 asset rows')
  const body = await ania.locator('body').innerText()
  for (const n of STUDIO_A_NAMES) if (body.includes(n)) throw new Error(`Studio A name visible: ${n}`)
  await shots(ania, 'b-ania')
})

await scenario('5 Mateusz adds a cabinet in build mode, then "Lampa E2E" (GR-0004)', async () => {
  await mateusz.getByRole('button', { name: 'EXPLORE' }).click()
  const camera = mateusz.getByRole('group', { name: 'Kamera' })
  await camera.getByRole('button', { name: 'Tryb budowy' }).click()
  const bar = mateusz.getByRole('toolbar', { name: 'Tryb budowy' })
  await mateusz.getByRole('group', { name: 'Dodaj moduł' }).getByRole('button', { name: 'Dodaj szafę', exact: true }).click()
  await camera.getByRole('button', { name: /^Zapisz układ/ }).click()
  await bar.waitFor({ state: 'detached', timeout: 15000 })
  await shots(mateusz, 'c-po-zapisie-ukladu')
  await mateusz.reload()
  await mateusz.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await goList(mateusz)
  await mateusz.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  const d = dialog(mateusz)
  await d.getByLabel('Nazwa').fill('Lampa E2E')
  // Pick the first slot of the last module group (the new cabinet).
  const val = await d.getByLabel('Miejsce').evaluate((sel) => {
    const groups = sel.querySelectorAll('optgroup')
    if (groups.length < 2) return null
    return groups[groups.length - 1].querySelector('option').value
  })
  if (!val) throw new Error('new cabinet not offered in the slot list after reload (layout not persisted)')
  await d.getByLabel('Miejsce').selectOption(val)
  await d.getByRole('button', { name: 'Dodaj sprzęt' }).click()
  await row(mateusz, 'Lampa E2E').getByText('GR-0004').waitFor({ timeout: 10000 })
})

await scenario('6 Piotrek returns FX3 as needing attention, Mateusz sees status and report', async () => {
  await openAsset(piotrek, 'Sony FX3')
  await card(piotrek, 'GR-0001').getByRole('button', { name: 'Zwróć', exact: true }).click()
  const d = dialog(piotrek)
  await d.getByLabel('Wymaga uwagi').check()
  await d.getByLabel('Opis').fill('Pęknięty osłonowy filtr E2E')
  await d.getByRole('button', { name: 'Potwierdź zwrot' }).click()
  await d.waitFor({ state: 'detached', timeout: 10000 })
  await mateusz.reload()
  await mateusz.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  // Regression: the 3D "Wymaga uwagi" label is in the scene's first render; it must survive canvas init.
  await mateusz.locator('.scene-label--attention').waitFor({ state: 'attached', timeout: 10000 })
  await openAsset(mateusz, 'Sony FX3')
  const c = card(mateusz, 'GR-0001')
  await c.getByText('Wymaga uwagi').first().waitFor({ timeout: 10000 })
  await c.getByText('Zgłoszona usterka').waitFor({ timeout: 5000 })
  await c.getByText('Pęknięty osłonowy filtr E2E').waitFor({ timeout: 5000 })
  await mateusz.getByRole('button', { name: 'AKTYWNOŚĆ' }).click()
  await mateusz.getByText(/Piotrek · zwrot · Sony FX3 GR-0001/).first().waitFor()
})

await scenario('6b Mateusz adds headphones: listed in the Słuchawki group, still there after reload', async () => {
  await goList(mateusz)
  await mateusz.getByRole('button', { name: '+ DODAJ SPRZĘT' }).click()
  const d = dialog(mateusz)
  await d.getByLabel('Nazwa').fill('Sony MDR-7506')
  await d.getByLabel('Rodzaj').selectOption({ label: 'Słuchawki' })
  // First free slot offered by the form.
  const val = await d.getByLabel('Miejsce').evaluate((sel) => {
    const o = [...sel.querySelectorAll('option')].find((x) => x.value && !x.disabled)
    return o ? o.value : null
  })
  if (!val) throw new Error('no free slot offered')
  await d.getByLabel('Miejsce').selectOption(val)
  await d.getByRole('button', { name: 'Dodaj sprzęt' }).click()
  await row(mateusz, 'Sony MDR-7506').waitFor({ timeout: 10000 })
  await mateusz.locator('tr.list-table__group').filter({ hasText: /Słuchawki, sztuk: 1/ }).waitFor({ timeout: 5000 })
  await mateusz.reload()
  await mateusz.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await goList(mateusz)
  await mateusz.locator('tr.list-table__group').filter({ hasText: /Słuchawki, sztuk: 1/ }).waitFor({ timeout: 10000 })
  await row(mateusz, 'Sony MDR-7506').waitFor({ timeout: 10000 })
})

await scenario('7 account switch in one tab: Ania never sees Studio A data, even in the first frame', async () => {
  await mateusz.getByRole('button', { name: 'LISTA' }).click()
  await signOut(mateusz)
  await mateusz.getByRole('heading', { name: 'LOGOWANIE' }).waitFor()
  // Record every body text change from now on, so no intermediate frame can leak a Studio A name.
  await mateusz.evaluate((names) => {
    window.__leaks = new Set()
    const check = () => { const t = document.body.innerText; for (const n of names) if (t.includes(n)) window.__leaks.add(n) }
    new MutationObserver(check).observe(document.body, { subtree: true, childList: true, characterData: true })
    window.__check = check
  }, STUDIO_A_NAMES)
  await mateusz.getByLabel('E-mail').fill('ania@studio-b.test')
  await mateusz.getByLabel('Hasło').fill(PASSWORD)
  await mateusz.getByRole('button', { name: 'Zaloguj się' }).click()
  await account(mateusz).waitFor({ timeout: 15000 })
  await mateusz.screenshot({ path: `${SHOTS}/d-po-zalogowaniu-ani.png` })
  await goList(mateusz)
  // Ania's two asset rows are rendered before the leak check.
  await assetRows(mateusz).nth(1).waitFor({ timeout: 10000 })
  await mateusz.waitForTimeout(500)
  const leaks = await mateusz.evaluate(() => { window.__check(); return [...window.__leaks] })
  if (leaks.length) throw new Error(`Studio A names visible for Ania: ${leaks.join(', ')}`)
  if ((await assetRows(mateusz).count()) !== 2) throw new Error('expected 2 asset rows for Ania')
})

await browser.close()
console.log(consoleErrors.length ? `\nConsole errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}` : '\nConsole errors: none')
console.log('\nReminder: `npx supabase db reset` restores the seed.')
if (failures.length || consoleErrors.length) {
  console.log(`\nFAILED: ${failures.join(', ') || '(console errors only)'}`)
  process.exit(1)
}
console.log('\nAll scenarios OK')
