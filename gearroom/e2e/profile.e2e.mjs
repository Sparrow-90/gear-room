// E2E for the profile dialog, 90s avatars and the position (Stanowisko): name change, avatar pick, position with team
// suggestions, avatar and position in the team list and the top bar, RLS/RPC checks, mobile.
// Run manually (not part of `npm test`): needs `npm run dev` on :5173 (with .env.local) and local Supabase seeded.
//   npx supabase db reset && npm run e2e:profile
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs), SHOTS_DIR (screenshots dir), APP_URL.
// Side effects: none that persist (Mateusz's name, avatar and position and Ania's position are restored). `npx supabase db reset` restores the seed.
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e-profile')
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

// Seed precondition: Mateusz can sign in, has his seed name, no avatar and no position yet.
let mateuszId
{
  const c = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
  const { data, error: se } = await c.auth.signInWithPassword({ email: 'mateusz@studio-a.test', password: PASSWORD })
  if (se) { console.error(`Cannot sign in as Mateusz (${se.message}). Run \`npx supabase db reset\` first.`); process.exit(2) }
  mateuszId = data.user.id
  const p = await c.from('profiles').select('display_name, avatar_key, position').eq('id', mateuszId).single()
  if (p.error || p.data.display_name !== 'Mateusz' || p.data.avatar_key !== null || p.data.position !== null) {
    console.error(`Mateusz should be "Mateusz" without an avatar and position (is ${JSON.stringify(p.data)}). Run \`npx supabase db reset\` first.`)
    process.exit(2)
  }
}

const consoleErrors = []
const failures = []
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let current = '-'

async function newPage(label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  // Every console error and page error fails the run (no whitelist).
  const record = (text) => consoleErrors.push(`[${label}@${current}] ${text}`)
  page.on('console', (m) => { if (m.type() === 'error') record(m.text()) })
  page.on('pageerror', (e) => record(`pageerror: ${e.message}`))
  return page
}

async function login(page, email) {
  await page.goto(APP)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await account(page).waitFor({ timeout: 15000 })
}
async function loginApp(page, email) {
  await login(page, email)
  await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
}
const people = (page) => page.getByRole('list', { name: 'Osoby' })
const goTeam = async (page) => {
  await page.getByRole('button', { name: 'ZESPÓŁ' }).click()
  await people(page).waitFor({ timeout: 10000 })
}
const person = (page, who) => people(page).getByRole('button', { name: new RegExp(`^${who}`) })
const dialog = (page) => page.getByRole('dialog')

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


const account = (page) => page.getByRole('button', { name: 'Profil', exact: true })
// The avatar button opens a menu; "Edytuj profil" opens the dialog.
const openProfile = async (page) => {
  await account(page).click()
  await page.getByRole('menuitem', { name: 'Edytuj profil' }).click()
}
const tile = (d, label) => d.getByRole('button', { name: label, exact: true })
const suggestions = (d) => d.locator('datalist option').evaluateAll((os) => os.map((o) => o.value))
const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const ania = async () => {
  const c = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
  const { error: se } = await c.auth.signInWithPassword({ email: 'ania@studio-b.test', password: PASSWORD })
  if (se) throw new Error(`Ania sign-in: ${se.message}`)
  return c
}

async function assertNoHorizontalOverflow(page, label) {
  let m
  for (let i = 0; i < 20; i++) {
    m = await page.evaluate(() => {
      const el = document.documentElement
      const dlg = document.querySelector('dialog[open]')
      return { s: el.scrollWidth, c: el.clientWidth, ds: dlg?.scrollWidth ?? 0, dc: dlg?.clientWidth ?? 0 }
    })
    if (m.s <= m.c && m.ds <= m.dc) return
    await page.waitForTimeout(100)
  }
  throw new Error(`${label}: horizontal overflow (page ${m.s} > ${m.c}, dialog ${m.ds} > ${m.dc})`)
}

let mateusz, piotrek

await scenario('1 Mateusz renames himself to "Mateusz W." and the top bar shows it (restored at the end)', async () => {
  mateusz = await newPage('mateusz')
  await loginApp(mateusz, 'mateusz@studio-a.test')
  await openProfile(mateusz)
  const d = dialog(mateusz)
  await d.getByRole('heading', { name: 'PROFIL' }).waitFor()
  await d.getByLabel('Imię').fill('Mateusz W.')
  await mateusz.screenshot({ path: `${SHOTS}/profile-dialog-1440.png` })
  await mateusz.setViewportSize({ width: 375, height: 812 })
  await mateusz.waitForTimeout(300)
  await mateusz.screenshot({ path: `${SHOTS}/profile-dialog-375.png` })
  await mateusz.setViewportSize({ width: 1440, height: 900 })
  await d.getByRole('button', { name: 'Zapisz' }).click()
  await d.waitFor({ state: 'detached', timeout: 10000 })
  await mateusz.waitForFunction(() => document.querySelector('.topbar__account-name')?.textContent === 'Mateusz W.', null, { timeout: 10000 })
})

await scenario('2 Mateusz picks the new ponytail avatar: the top bar shows an SVG path, not initials', async () => {
  await openProfile(mateusz)
  const d = dialog(mateusz)
  await d.getByRole('heading', { name: 'PROFIL' }).waitFor()
  await tile(d, 'Kucyk').click()
  if ((await tile(d, 'Kucyk').getAttribute('aria-pressed')) !== 'true') throw new Error('ponytail tile not pressed')
  await d.getByRole('button', { name: 'Zapisz' }).click()
  await d.waitFor({ state: 'detached', timeout: 10000 })
  await account(mateusz).locator('svg path').waitFor({ timeout: 10000 })
  if ((await account(mateusz).locator('svg path').count()) !== 1) throw new Error('avatar should be a single path')
  if (/^MW/.test((await account(mateusz).locator('.avatar').textContent()) ?? '')) throw new Error('initials still shown')
  await mateusz.screenshot({ path: `${SHOTS}/topbar-avatar-1440.png` })
})

await scenario('2a Ania (Studio B) sets her own position "Grafik" via RPC (for the leak check below)', async () => {
  const c = await ania()
  const r = await c.rpc('set_position', { p_position: 'Grafik' })
  if (r.error || r.data?.ok !== true) throw new Error(`set_position: ${r.error?.message ?? JSON.stringify(r.data)}`)
})

await scenario('2b Mateusz: Stanowisko suggests only Studio A positions, saves "Reżyser", top bar hint shows it', async () => {
  await mateusz.reload()
  await mateusz.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await openProfile(mateusz)
  const d = dialog(mateusz)
  await d.getByRole('heading', { name: 'PROFIL' }).waitFor()
  const field = d.getByLabel('Stanowisko')
  if ((await field.inputValue()) !== '') throw new Error('position should start empty')
  const opts = await suggestions(d)
  if (!sameList(opts, ['Dźwiękowiec', 'Operator'])) throw new Error(`suggestions ${JSON.stringify(opts)}, expected Dźwiękowiec, Operator (no Grafik)`)
  await field.fill('x'.repeat(41))
  await d.getByText('41 / 40 · za długie').waitFor()
  if (await d.getByRole('button', { name: 'Zapisz' }).isEnabled()) throw new Error('Zapisz enabled with 41 characters')
  await field.fill('  Reżyser ')
  await d.getByRole('button', { name: 'Zapisz' }).click()
  await d.waitFor({ state: 'detached', timeout: 10000 })
  await openProfile(mateusz)
  await d.getByRole('heading', { name: 'PROFIL' }).waitFor()
  if ((await field.inputValue()) !== 'Reżyser') throw new Error(`field shows ${JSON.stringify(await field.inputValue())}`)
  await d.getByRole('button', { name: 'Anuluj' }).click()
  await d.waitFor({ state: 'detached' })
  await mateusz.waitForFunction(() => document.querySelector('.topbar__account')?.title.startsWith('Mateusz W. · Reżyser\n'), null, { timeout: 10000 })
})

await scenario('3 Piotrek sees the ponytail avatar and the position of Mateusz in ZESPÓŁ; his own suggestions skip "Operator"', async () => {
  piotrek = await newPage('piotrek')
  await loginApp(piotrek, 'piotrek@studio-a.test')
  await goTeam(piotrek)
  const r = person(piotrek, 'Mateusz')
  await r.waitFor({ timeout: 10000 })
  await r.locator('svg path').waitFor({ timeout: 10000 })
  await r.locator('.team-row__position', { hasText: 'Reżyser' }).waitFor({ timeout: 10000 })
  const albert = person(piotrek, 'Albert')
  if ((await albert.locator('.team-row__position').textContent()) !== 'Dźwiękowiec') throw new Error('Albert position missing')
  await piotrek.screenshot({ path: `${SHOTS}/team-avatars-1440.png`, fullPage: true })
  await piotrek.setViewportSize({ width: 375, height: 812 })
  await piotrek.waitForTimeout(300)
  await piotrek.screenshot({ path: `${SHOTS}/team-avatars-375.png`, fullPage: true })
  await piotrek.setViewportSize({ width: 1440, height: 900 })
  await openProfile(piotrek)
  const d = dialog(piotrek)
  await d.getByRole('heading', { name: 'PROFIL' }).waitFor()
  if ((await d.getByLabel('Stanowisko').inputValue()) !== 'Operator') throw new Error('Piotrek should see his seed position')
  const opts = await suggestions(d)
  if (!sameList(opts, ['Dźwiękowiec', 'Reżyser'])) throw new Error(`Piotrek suggestions ${JSON.stringify(opts)}`)
  await d.getByRole('button', { name: 'Anuluj' }).click()
  await d.waitFor({ state: 'detached' })
})

await scenario('4 Ania (Studio B): set_avatar("../x") gives INVALID_INPUT, Mateusz profile is invisible to her; position restored', async () => {
  const c = await ania()
  const bad = await c.rpc('set_avatar', { p_key: '../x' })
  const msg = `${bad.error?.message ?? ''} ${JSON.stringify(bad.data ?? '')}`
  if (!msg.includes('INVALID_INPUT')) throw new Error(`expected INVALID_INPUT, got ${msg}`)
  const sel = await c.from('profiles').select('id, avatar_key').eq('id', mateuszId)
  if (sel.error || sel.data.length !== 0) throw new Error(`Ania sees ${sel.data?.length ?? '?'} rows of Mateusz's profile (${sel.error?.message ?? 'no error'})`)
  const long = await c.rpc('set_position', { p_position: 'x'.repeat(41) })
  if (!`${long.error?.message ?? ''} ${JSON.stringify(long.data ?? '')}`.includes('INVALID_INPUT')) throw new Error('41 characters should give INVALID_INPUT')
  const clear = await c.rpc('set_position', { p_position: '' })
  if (clear.error || clear.data?.ok !== true) throw new Error(`clearing Ania's position: ${clear.error?.message ?? JSON.stringify(clear.data)}`)
})

await scenario('5 Mateusz picks Inicjały and the initials come back; name and (empty) position restored', async () => {
  await openProfile(mateusz)
  const d = dialog(mateusz)
  await tile(d, 'Inicjały').click()
  await d.getByLabel('Imię').fill('Mateusz')
  await d.getByLabel('Stanowisko').fill('')
  await d.getByRole('button', { name: 'Zapisz' }).click()
  await d.waitFor({ state: 'detached', timeout: 10000 })
  await mateusz.waitForFunction(() => !document.querySelector('.topbar__account svg'), null, { timeout: 10000 })
  if (!((await account(mateusz).locator('.avatar').textContent()) ?? '').trim()) throw new Error('no initials')
  await mateusz.waitForFunction(() => document.querySelector('.topbar__account-name')?.textContent === 'Mateusz', null, { timeout: 10000 })
  await mateusz.waitForFunction(() => document.querySelector('.topbar__account')?.title.startsWith('Mateusz\n'), null, { timeout: 10000 })
  const c = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
  await c.auth.signInWithPassword({ email: 'mateusz@studio-a.test', password: PASSWORD })
  const p = await c.from('profiles').select('display_name, avatar_key, position').eq('id', mateuszId).single()
  if (p.data?.display_name !== 'Mateusz' || p.data.avatar_key !== null || p.data.position !== null) throw new Error(`not restored: ${JSON.stringify(p.data)}`)
})

await scenario('6 phone 375x812: profile dialog without horizontal scroll', async () => {
  await mateusz.setViewportSize({ width: 375, height: 812 })
  await mateusz.waitForTimeout(300)
  await openProfile(mateusz)
  await dialog(mateusz).getByRole('heading', { name: 'PROFIL' }).waitFor()
  await assertNoHorizontalOverflow(mateusz, 'profile 375')
  // Header and footer stay put, the body scrolls: Zapisz is on screen without scrolling the page.
  const save = await dialog(mateusz).getByRole('button', { name: 'Zapisz' }).boundingBox()
  if (!save || save.y < 0 || save.y + save.height > 812) throw new Error(`Zapisz off screen: ${JSON.stringify(save)}`)
  await dialog(mateusz).getByLabel('Stanowisko').waitFor()
  await mateusz.screenshot({ path: `${SHOTS}/profile-dialog-phone-375.png` })
  await mateusz.keyboard.press('Escape')
  await dialog(mateusz).waitFor({ state: 'detached' })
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
