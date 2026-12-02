// E2E for live changes (Realtime): three browser contexts at once (Mateusz, Piotrek from Studio A; Ania from Studio B).
// Run manually (not part of `npm test`): needs `npm run dev` on :5173 (with .env.local, DEV mode for `window.__realtimeEvents`)
// and local Supabase seeded.
//   npx supabase db reset && npm run e2e:realtime
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs), SHOTS_DIR (screenshots dir), APP_URL.
// Side effects: Albert promoted to admin, FX3 checked out by Piotrek, a fixture renamed by Albert, profile names rewritten
// with their own value. `npx supabase db reset` restores the seed.
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e-realtime')
const PASSWORD = 'gearroom-dev'
/** The plan's promise: a change shows up in another window within 3 s, without reloading the page. */
const LIVE_MS = 3000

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** A signed-in API client (the same publishable key and RPCs as the app). */
async function api(email) {
  const c = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) { console.error(`Cannot sign in as ${email} (${error.message}). Run \`npx supabase db reset\` first.`); process.exit(2) }
  return { c, uid: data.user.id }
}
const rpc = async (client, fn, args) => {
  const { data, error } = await client.c.rpc(fn, args)
  if (error || data?.ok === false) throw new Error(`${fn}: ${error?.message ?? data?.error}`)
  return data
}

// Seed precondition: Studio A has 3 assets, 3 members (Albert a member) and no active loan; Ania is in another workspace.
const mApi = await api('mateusz@studio-a.test')
const aniaApi = await api('ania@studio-b.test')
let albertId
{
  const assets = await mApi.c.from('assets').select('id')
  const members = await mApi.c.from('memberships').select('user_id, role, workspace_id')
  const loans = await mApi.c.from('loans').select('id').is('returned_at', null)
  const { data: albertProfile } = await mApi.c.from('profiles').select('id').eq('email', 'albert@studio-a.test').maybeSingle()
  const albert = members.data?.find((m) => m.user_id === albertProfile?.id)
  const aniaWs = await aniaApi.c.from('memberships').select('workspace_id')
  if (assets.error || assets.data?.length !== 3 || members.error || members.data?.length !== 3 || loans.error || loans.data?.length !== 0
    || albert?.role !== 'member' || !aniaWs.data?.length || aniaWs.data[0].workspace_id === members.data[0].workspace_id) {
    console.error('Studio A should have 3 assets, 3 members (Albert a member), no active loans; Ania in Studio B. Run `npx supabase db reset` first.')
    process.exit(2)
  }
  albertId = albert.user_id
}
// A second admin who can save a layout while Mateusz is building (Piotrek may not). Albert signs in after the promotion.
await rpc(mApi, 'set_member_role', { p_user_id: albertId, p_role: 'admin' })
const albertApi = await api('albert@studio-a.test')

// A modified client as Ania (Node): subscriptions on the signal table without a filter and with Studio A's filter.
// RLS (not the app's own filter) must keep Studio A's signals from her.
const foreignEvents = []
{
  const { data: wsA } = await mApi.c.from('memberships').select('workspace_id').eq('user_id', mApi.uid).single()
  const subscribeAs = (client, name, filter) => new Promise((resolve, reject) => {
    const ch = client.c.channel(`e2e-hostile-${name}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'realtime_signals', ...(filter ? { filter } : {}) }, (p) => foreignEvents.push(`${name}: ${p.eventType}`))
      .on('system', {}, (m) => {
        if (m?.extension !== 'postgres_changes') return
        if (m.status === 'ok') resolve(ch)
        else reject(new Error(`${name}: ${m.message}`))
      })
    ch.subscribe()
  })
  await subscribeAs(aniaApi, 'unfiltered', null)
  await subscribeAs(await api('ania@studio-b.test'), 'studio-a-filter', `workspace_id=eq.${wsA.workspace_id}`)
}

const consoleErrors = []
const failures = []
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let current = '-'

/** Main-frame navigations per page after login: any increase means the page was reloaded. */
const navigations = new Map()
async function newPage(label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  // Every console error and page error fails the run (no whitelist).
  const record = (text) => consoleErrors.push(`[${label}@${current}] ${text}`)
  page.on('console', (m) => { if (m.type() === 'error') record(m.text()) })
  page.on('pageerror', (e) => record(`pageerror: ${e.message}`))
  navigations.set(page, 0)
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) navigations.set(page, navigations.get(page) + 1) })
  return page
}

async function loginApp(page, email) {
  await page.goto(APP)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
}
const indicator = (page) => page.locator('.topbar__live')
const waitLive = (page, state, timeout = 15000) => page.locator(`.topbar__live[data-live="${state}"]`).waitFor({ timeout })
/** Signals this tab received (DEV counter in src/data/realtime.ts). */
const events = (page) => page.evaluate(() => window.__realtimeEvents ?? 0)
const row = (page, text) => page.getByRole('row').filter({ hasText: text })
const card = (page, code) => page.getByRole('region', { name: `Karta ${code}` })
const dialog = (page) => page.getByRole('dialog')
const people = (page) => page.getByRole('list', { name: 'Osoby' })
const person = (page, who) => people(page).getByRole('button', { name: new RegExp(`^${who}`) })
const BANNER = 'Brak połączenia — dane mogą być nieaktualne.'
const WARNING = 'Ktoś właśnie zmienił układ pokoju — zapis może się nie udać.'

async function openAsset(page, text) {
  await page.getByRole('button', { name: 'LISTA' }).click()
  await row(page, text).first().waitFor({ timeout: 10000 })
  await row(page, text).first().click()
}
async function checkoutFx3(page) {
  await openAsset(page, 'Sony FX3')
  await card(page, 'GR-0001').getByRole('button', { name: 'Pobierz', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Potwierdź pobranie' }).click()
  await card(page, 'GR-0001').getByRole('status').filter({ hasText: 'Pobrano.' }).waitFor({ timeout: 10000 })
}
async function returnFx3(page) {
  await openAsset(page, 'Sony FX3')
  await card(page, 'GR-0001').getByRole('button', { name: 'Zwróć', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Potwierdź zwrot' }).click()
  await dialog(page).waitFor({ state: 'detached', timeout: 10000 })
}
/** Waits until `fn` holds (polled), within `ms`; returns the elapsed time. */
async function within(ms, what, fn) {
  const t0 = Date.now()
  while (!(await fn())) {
    if (Date.now() - t0 > ms) throw new Error(`${what}: not within ${ms} ms`)
    await sleep(50)
  }
  return Date.now() - t0
}
const visible = (locator) => locator.isVisible().catch(() => false)
const assertNoReload = (page, label) => {
  if (navigations.get(page) !== baseNav.get(page)) throw new Error(`${label}: the page was reloaded`)
}
/** A change of `who`'s own profile (same name written again): a signal for their workspace only. */
async function touchProfile(client) {
  const { data } = await client.c.from('profiles').select('display_name').eq('id', client.uid).single()
  await rpc(client, 'update_profile', { p_display_name: data.display_name })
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

const mateusz = await newPage('mateusz')
const piotrek = await newPage('piotrek')
const ania = await newPage('ania')
const baseNav = new Map()
let aniaBase = 0

// Setup (not a scenario): all three signed in and live; a warm-up signal reaches Mateusz and Piotrek.
try {
  await Promise.all([loginApp(mateusz, 'mateusz@studio-a.test'), loginApp(piotrek, 'piotrek@studio-a.test'), loginApp(ania, 'ania@studio-b.test')])
  await Promise.all([waitLive(mateusz, 'live'), waitLive(piotrek, 'live'), waitLive(ania, 'live')])
  for (const p of [mateusz, piotrek, ania]) baseNav.set(p, navigations.get(p))
  aniaBase = await events(ania)
  if (aniaBase !== 0) throw new Error(`Ania received ${aniaBase} signals before any change`)
  // „Na żywo” now means the server confirmed the postgres_changes subscription, so the first signal should arrive on
  // the first attempt. The loop stays as a guard and reports how many attempts it took.
  const before = await events(mateusz)
  for (let i = 0; ; i++) {
    await touchProfile(mApi)
    try {
      await within(3000, 'warm-up', async () => (await events(mateusz)) > before)
      console.log(`Warm-up: first signal after ${i + 1} attempt(s)`)
      break
    } catch (e) {
      if (i >= 9) throw e
    }
  }
  await within(3000, 'Piotrek warm-up', async () => (await events(piotrek)) > 0)
} catch (e) {
  console.error(`Setup failed: ${e.message}`)
  await browser.close()
  process.exit(1)
}

await scenario('1 Piotrek checks out FX3: Mateusz\'s open card shows „Pobrany” within 3 s, without a reload', async () => {
  await openAsset(mateusz, 'Sony FX3')
  const c = card(mateusz, 'GR-0001')
  await c.getByText('Dostępny').first().waitFor({ timeout: 10000 })
  const before = await events(mateusz)
  await checkoutFx3(piotrek)
  const ms = await within(LIVE_MS, 'FX3 „Pobrany” at Mateusz', () => visible(c.getByText('Pobrany').first()))
  await c.getByText('Piotrek').first().waitFor({ timeout: 2000 })
  if ((await events(mateusz)) <= before) throw new Error('no signal counted at Mateusz')
  assertNoReload(mateusz, 'Mateusz')
  console.log(`      (${ms} ms)`)
})

await scenario('2 Mateusz on ZESPÓŁ sees Piotrek\'s „1 szt.” go and come back live, without a reload', async () => {
  await mateusz.getByRole('button', { name: 'ZESPÓŁ' }).click()
  await people(mateusz).waitFor({ timeout: 10000 })
  const tag = person(mateusz, 'Piotrek').getByText('1 szt.')
  await tag.waitFor({ timeout: 10000 })
  let before = await events(mateusz)
  await returnFx3(piotrek)
  await within(LIVE_MS, '„1 szt.” gone after the return', async () => !(await visible(tag)))
  if ((await events(mateusz)) <= before) throw new Error('no signal counted at Mateusz (return)')
  before = await events(mateusz)
  await checkoutFx3(piotrek)
  const ms = await within(LIVE_MS, '„1 szt.” back after the checkout', () => visible(tag))
  if ((await events(mateusz)) <= before) throw new Error('no signal counted at Mateusz (checkout)')
  assertNoReload(mateusz, 'Mateusz')
  console.log(`      (${ms} ms)`)
})

await scenario('3 Ania (Studio B) received no signal during 1–2; her own workspace\'s change does reach her', async () => {
  const n = await events(ania)
  if (n !== aniaBase) throw new Error(`Ania received ${n - aniaBase} signal(s) from Studio A`)
  // The modified client (no filter / Studio A's filter) got nothing either, although Studio A changed many times.
  if (foreignEvents.length) throw new Error(`Ania's modified client received: ${foreignEvents.join(', ')}`)
  // Her subscription works (so the 0 above means something): a Studio B change arrives.
  for (let i = 0; ; i++) {
    await touchProfile(aniaApi)
    try {
      await within(3000, 'Ania\'s own signal', async () => (await events(ania)) > n)
      break
    } catch (e) {
      if (i >= 4) throw e
    }
  }
  // The modified client's unfiltered subscription works too: it gets her own workspace's signal.
  await within(3000, 'modified client: own signal', async () => foreignEvents.some((e) => e.startsWith('unfiltered')))
  if (foreignEvents.some((e) => e.startsWith('studio-a-filter'))) throw new Error('the Studio A filter delivered a signal')
  assertNoReload(ania, 'Ania')
})

await scenario('4 Mateusz builds; Albert (second admin) saves a layout: warning shows, the draft stays; „Odrzuć moje zmiany” leaves', async () => {
  await mateusz.getByRole('button', { name: 'EXPLORE' }).click()
  await mateusz.getByRole('button', { name: 'TRYB BUDOWY' }).click()
  const toolbar = mateusz.getByRole('toolbar', { name: 'Tryb budowy' })
  await toolbar.waitFor({ timeout: 10000 })
  await toolbar.getByRole('button', { name: 'Walizka' }).click()
  const save = toolbar.getByRole('button', { name: 'Zapisz układ' })
  await within(5000, 'draft dirty', () => save.isEnabled())
  // Albert renames a fixture (a real layout change: the version goes up).
  const { data: room } = await albertApi.c.from('rooms').select('layout_version').single()
  const { data: fx } = await albertApi.c.from('fixtures').select('id, type, prefix, label, x, z, rotation').order('prefix')
  const fixtures = fx.map((f, i) => ({ ...f, x: Number(f.x), z: Number(f.z), label: i === 0 ? `${f.label} E2E` : f.label }))
  const res = await rpc(albertApi, 'save_layout', { p_fixtures: fixtures, p_expected_version: room.layout_version, p_operation_id: randomUUID() })
  if (res.layout_version !== room.layout_version + 1) throw new Error(`layout version not bumped: ${JSON.stringify(res)}`)
  const warning = mateusz.getByRole('alert').filter({ hasText: WARNING })
  const ms = await within(LIVE_MS, 'build warning', () => visible(warning))
  // The draft stays until Mateusz decides: still building, the unsaved change still there.
  if (!(await toolbar.isVisible()) || !(await save.isEnabled())) throw new Error('the draft was dropped')
  await mateusz.screenshot({ path: `${SHOTS}/realtime-build-warning-1440.png` })
  await warning.getByRole('button', { name: 'Odrzuć moje zmiany' }).click()
  await toolbar.waitFor({ state: 'detached', timeout: 5000 })
  await warning.waitFor({ state: 'detached', timeout: 5000 })
  assertNoReload(mateusz, 'Mateusz')
  console.log(`      (${ms} ms)`)
})

await scenario('5 Mateusz goes offline: „Offline” and the banner; back online: „Na żywo” and fresh data', async () => {
  await openAsset(mateusz, 'Sony FX3')
  const c = card(mateusz, 'GR-0001')
  await c.getByText('Pobrany').first().waitFor({ timeout: 10000 })
  await mateusz.context().setOffline(true)
  await waitLive(mateusz, 'offline', 5000)
  await mateusz.getByRole('status').filter({ hasText: BANNER }).waitFor({ timeout: 5000 })
  if ((await indicator(mateusz).textContent()) !== 'Offline') throw new Error(`indicator: ${await indicator(mateusz).textContent()}`)
  await mateusz.screenshot({ path: `${SHOTS}/realtime-offline-1440.png` })
  await mateusz.setViewportSize({ width: 375, height: 812 })
  await mateusz.waitForTimeout(300)
  await mateusz.screenshot({ path: `${SHOTS}/realtime-offline-375.png` })
  await mateusz.setViewportSize({ width: 1440, height: 900 })
  // Missed while offline: Piotrek returns FX3.
  await returnFx3(piotrek)
  await sleep(1000)
  if (!(await visible(c.getByText('Pobrany').first()))) throw new Error('offline view changed (should show the last read)')
  await mateusz.context().setOffline(false)
  const t0 = Date.now()
  await waitLive(mateusz, 'live', 30000)
  await c.getByText('Dostępny').first().waitFor({ timeout: 10000 })
  await mateusz.getByText(BANNER).waitFor({ state: 'detached', timeout: 5000 })
  if ((await indicator(mateusz).textContent()) !== 'Na żywo') throw new Error(`indicator: ${await indicator(mateusz).textContent()}`)
  assertNoReload(mateusz, 'Mateusz')
  await mateusz.screenshot({ path: `${SHOTS}/realtime-live-1440.png` })
  console.log(`      (live again after ${Date.now() - t0} ms)`)
})

await scenario('6 indicator at 375 px: a labelled dot, no horizontal scroll', async () => {
  await mateusz.setViewportSize({ width: 375, height: 812 })
  await mateusz.waitForTimeout(300)
  const dot = mateusz.getByRole('img', { name: 'Na żywo' })
  await dot.waitFor({ timeout: 5000 })
  const m = await mateusz.evaluate(() => {
    const bar = document.querySelector('.topbar')
    const live = document.querySelector('.topbar__live').getBoundingClientRect()
    return { bar: bar.scrollWidth - bar.clientWidth, doc: document.documentElement.scrollWidth, right: live.right, w: live.width, text: document.querySelector('.topbar__live').textContent }
  })
  if (m.bar > 0) throw new Error(`top bar overflows by ${m.bar} px`)
  if (m.doc > 375) throw new Error(`document scrollWidth ${m.doc} > 375`)
  if (m.right > 375 || m.w === 0) throw new Error(`indicator not fully visible (right ${m.right}, width ${m.w})`)
  if (m.text !== '') throw new Error(`phone indicator shows text: ${m.text}`)
  await mateusz.screenshot({ path: `${SHOTS}/realtime-live-375.png` })
  await mateusz.setViewportSize({ width: 1440, height: 900 })
})

await browser.close()
console.log(consoleErrors.length ? `\nConsole errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}` : '\nConsole errors: none')
console.log('\nReminder: `npx supabase db reset` restores the seed.')
if (failures.length || consoleErrors.length) {
  console.log(`\nFAILED: ${failures.join(', ') || '(console errors only)'}`)
  process.exit(1)
}
console.log('\nAll scenarios OK')
// The Node Realtime clients keep sockets open.
process.exit(0)
