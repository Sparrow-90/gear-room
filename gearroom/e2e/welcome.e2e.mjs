// E2E for the welcome dialog, the tutorial cards, the "Zacznij tutaj" spotlight and the Pomoc panel.
// Run manually (not part of `npm test`): needs `npm run dev` on :5173, local Supabase and Mailpit (:54324).
//   npm run e2e:welcome
// Env: PLAYWRIGHT_CORE, APP_URL, MAILPIT_URL.
// Side effects: leaves two e2e-welcome-*@nowa.test users and a "Studio Powitanie" workspace (run `npx supabase db reset` afterwards).
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'
const PASSWORD = 'gearroom-dev'

let chromium
try {
  ;({ chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core'))
} catch {
  console.error('playwright-core not found. Set PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs (or install playwright-core).')
  process.exit(2)
}

const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  .split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))

const consoleErrors = []
const failures = []
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const stamp = Date.now()
const ORG = 'Studio Powitanie'

const account = (page) => page.getByRole('button', { name: 'Konto', exact: true })
const dialog = (page) => page.getByRole('dialog', { name: 'Witaj w Gear Room' })
async function newPage(ctx, label) {
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${label}] ${m.text()}`) })
  page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror: ${e.message}`))
  return page
}
const newCtx = (viewport = { width: 1440, height: 900 }) => browser.newContext({ viewport })

async function mailLink(to) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()
    const m = (list.messages ?? [])[0]
    if (m) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()
      const match = msg.HTML.match(/href="(https?:\/\/[^"]*\/(?:potwierdz|nowe-haslo)\?token_hash=[^"]*)"/)
      if (match) return match[1].replace(/&amp;/g, '&')
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`No mail with link for ${to}`)
}

async function signUp(page, name, email) {
  await page.goto(APP)
  await page.getByRole('button', { name: 'Nie masz konta? Zarejestruj się' }).click()
  await page.getByLabel('Imię').fill(name)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('checkbox', { name: /Akceptuję Regulamin/ }).check()
  await page.getByRole('button', { name: 'Załóż konto' }).click()
  await page.getByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' }).waitFor()
  await page.goto(await mailLink(email))
  await page.getByRole('heading', { name: 'DOŁĄCZ DO ORGANIZACJI' }).waitFor({ timeout: 15000 })
}

async function scenario(name, fn) {
  try {
    await fn()
    console.log(`OK    ${name}`)
  } catch (e) {
    failures.push(name)
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n')[0]}`)
  }
}

// The spotlight targets "Tryb budowy" (admin, EXPLORE) or the LISTA tab (no WebGL): accept both.
const spotlight = (page) => page.getByRole('group', { name: 'Zacznij tutaj' })
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

// The server flag, read through the user's own client (sessionStorage in the same tab could hide a broken RPC).
async function expectServerWelcomed(email) {
  const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
  const { error: se } = await sb.auth.signInWithPassword({ email, password: PASSWORD })
  if (se) throw new Error(`sb sign-in ${email}: ${se.message}`)
  const { data, error } = await sb.rpc('my_welcome_state')
  if (error || !data?.ok || data.welcomed !== true) throw new Error(`my_welcome_state for ${email}: ${error?.message ?? JSON.stringify(data)}`)
}
// A fresh browser context (empty sessionStorage) logs the same user in: no welcome may appear.
async function expectNoWelcomeInFreshContext(email, label) {
  const ctx = await newCtx(); const page = await newPage(ctx, label)
  await page.goto(APP)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await page.waitForTimeout(2500)
  if (await page.getByRole('dialog').count()) throw new Error(`welcome shown to ${email} in a fresh context`)
  await ctx.close()
}

const adminEmail = `e2e-welcome-${stamp}@nowa.test`
const memberEmail = `e2e-welcome-m-${stamp}@nowa.test`
let adminCtx, admin, inviteToken

await scenario('1 new admin: welcome -> 5 cards -> Zakończ -> spotlight -> Rozumiem', async () => {
  adminCtx = await newCtx(); admin = await newPage(adminCtx, 'admin')
  await signUp(admin, 'Ewa Powitanie', adminEmail)
  await admin.getByLabel('Nazwa organizacji').fill(ORG)
  await admin.getByRole('button', { name: 'Utwórz' }).click()
  await dialog(admin).waitFor({ timeout: 20000 })
  await dialog(admin).getByText(ORG, { exact: true }).waitFor()
  await dialog(admin).getByRole('button', { name: 'Pokaż samouczek · 1 min' }).click()
  const cardsDlg = admin.getByRole('dialog')
  await cardsDlg.getByText(/^1 \/ \d+$/).waitFor()
  const total = Number((await cardsDlg.getByText(/^1 \/ \d+$/).textContent()).split('/')[1])
  // WebGL missing -> no EXPLORE -> fewer cards; with 3D an admin sees 5.
  if (total !== 5) throw new Error(`expected 5 cards for an admin, got ${total}`)
  for (let i = 1; i < total; i++) {
    await cardsDlg.getByRole('button', { name: 'Dalej' }).click()
    await cardsDlg.getByText(`${i + 1} / ${total}`).waitFor()
  }
  await cardsDlg.getByRole('button', { name: 'Zakończ' }).click()
  await spotlight(admin).waitFor({ timeout: 10000 })
  await admin.locator('[data-tour="build"]').waitFor() // admin with EXPLORE: the highlight points at Tryb budowy
  await spotlight(admin).getByRole('button', { name: 'Rozumiem' }).click()
  await spotlight(admin).waitFor({ state: 'detached', timeout: 5000 })
  if (await admin.locator('dialog[open]').count()) throw new Error('a dialog is still open')
})

await scenario('2 reload: no welcome again', async () => {
  await admin.reload()
  await admin.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await admin.waitForTimeout(2000)
  if (await admin.getByRole('dialog').count()) throw new Error('welcome reappeared after reload')
  await expectServerWelcomed(adminEmail)
  await expectNoWelcomeInFreshContext(adminEmail, 'admin-fresh')
})

await scenario('3 Pomoc: Urządzanie magazynu -> Uruchom -> cards -> Pomiń', async () => {
  await account(admin).click()
  await admin.getByRole('menuitem', { name: 'Pomoc' }).click()
  const panel = admin.getByRole('dialog', { name: 'Pomoc' })
  await panel.waitFor()
  await panel.getByText('Urządzanie magazynu', { exact: true }).waitFor()
  await panel.getByRole('button', { name: 'Uruchom' }).click()
  const cardsDlg = admin.locator('dialog[open]')
  await cardsDlg.getByText(/^1 \/ 5$/).waitFor()
  await cardsDlg.getByRole('button', { name: 'Pomiń' }).click()
  await admin.locator('dialog[open]').waitFor({ state: 'detached', timeout: 5000 })
  if (await admin.getByText('Witaj w Gear Room').count()) throw new Error('welcome title shown by the tutorial')
})

await scenario('4 member joins by code: welcome -> Przejdź do magazynu -> reload -> none; Pomoc has no Urządzanie magazynu', async () => {
  const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
  const { error: se } = await sb.auth.signInWithPassword({ email: adminEmail, password: PASSWORD })
  if (se) throw new Error(`sb sign-in: ${se.message}`)
  const { data, error } = await sb.rpc('create_invite_link')
  if (error || !data?.ok) throw new Error(`create_invite_link failed: ${error?.message ?? JSON.stringify(data)}`)
  inviteToken = data.token
  try {
    const ctx = await newCtx(); const page = await newPage(ctx, 'member')
    await signUp(page, 'Jan Uczestnik', memberEmail)
    await page.getByLabel('Kod zaproszenia').fill(inviteToken)
    await page.getByRole('button', { name: 'Dołącz', exact: true }).last().click()
    await dialog(page).waitFor({ timeout: 20000 })
    await dialog(page).getByText(ORG, { exact: true }).waitFor()
    await dialog(page).getByRole('button', { name: 'Przejdź do magazynu' }).click()
    await page.locator('dialog[open]').waitFor({ state: 'detached', timeout: 5000 })
    await page.reload()
    await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
    await page.waitForTimeout(2000)
    if (await page.getByRole('dialog').count()) throw new Error('welcome reappeared after reload')
    await expectServerWelcomed(memberEmail)
    await expectNoWelcomeInFreshContext(memberEmail, 'member-fresh')
    await account(page).click()
    await page.getByRole('menuitem', { name: 'Pomoc' }).click()
    const panel = page.getByRole('dialog', { name: 'Pomoc' })
    await panel.getByText('Codzienna praca', { exact: true }).waitFor()
    if (await panel.getByText('Urządzanie magazynu', { exact: true }).count()) throw new Error('member sees admin group')
    await ctx.close()
  } finally {
    await sb.rpc('revoke_invite_link')
  }
})

await scenario('5 phone 390x844: welcome fits without horizontal scroll', async () => {
  // A third, fresh account on a phone viewport (the welcome is shown once per membership).
  const email = `e2e-welcome-p-${stamp}@nowa.test`
  const ctx = await newCtx({ width: 390, height: 844 }); const page = await newPage(ctx, 'phone')
  await signUp(page, 'Ola Telefon', email)
  await page.getByLabel('Nazwa organizacji').fill('Studio Telefon')
  await page.getByRole('button', { name: 'Utwórz' }).click()
  await dialog(page).waitFor({ timeout: 20000 })
  await page.waitForTimeout(600)
  if (!(await noHScroll(page))) throw new Error('page scrolls horizontally')
  const box = await dialog(page).boundingBox()
  if (!box || box.x < -1 || box.x + box.width > 391) throw new Error(`dialog outside the viewport: ${JSON.stringify(box)}`)
  if (!(await dialog(page).evaluate((d) => d.scrollWidth <= d.clientWidth + 1))) throw new Error('dialog content overflows horizontally')
  await dialog(page).getByRole('button', { name: 'Pokaż samouczek · 1 min' }).click()
  await page.waitForTimeout(400)
  if (!(await noHScroll(page))) throw new Error('cards scroll horizontally')
  await ctx.close()
})

await scenario('6 seed account (Mateusz) sees no welcome', async () => {
  const ctx = await newCtx(); const page = await newPage(ctx, 'mateusz')
  await page.goto(APP)
  await page.getByLabel('E-mail').fill('mateusz@studio-a.test')
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
  await page.waitForTimeout(2500)
  if (await page.getByRole('dialog').count()) throw new Error('seed account got a dialog')
  await ctx.close()
})

await adminCtx?.close()
await browser.close()
console.log(consoleErrors.length ? `\nConsole errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}` : '\nConsole errors: none')
if (failures.length || consoleErrors.length) {
  console.log(`\nFAILED: ${failures.join(', ') || '(console errors only)'}`)
  process.exit(1)
}
console.log('\nAll scenarios OK')
console.log('Reminder: run `npx supabase db reset` before `npm run db:test` (E2E leaves e2e users and workspaces).')
