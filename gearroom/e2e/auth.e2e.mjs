// E2E for accounts: login, sign-up + onboarding, invite link, password reset, reload.
// Run manually (not part of `npm test`): needs `npm run dev` on :5173, local Supabase and Mailpit (:54324).
//   npm run e2e:auth
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs; default: `playwright-core` resolved normally),
//      SHOTS_DIR (screenshots output dir; default: <tmp>/gearroom-e2e), APP_URL, MAILPIT_URL.
// Side effects: leaves e2e-*@nowa.test users, "Studio E2E" workspaces, extra Studio A members and a revoked invite link.
//   Run `npx supabase db reset` (npm run db:reset) before `npm run db:test`.
// Note: the reset scenario changes Ola's password and restores it at the end ('gearroom-dev').
import { readFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e')
const PASSWORD = 'gearroom-dev'
const NEW_PASSWORD = 'gearroom-new-1'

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
const SB_URL = env.VITE_SUPABASE_URL
const SB_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY

const consoleErrors = []
const failures = []
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })


// Signing out lives in the menu under the avatar.
const account = (page) => page.getByRole('button', { name: 'Konto', exact: true })
const signOut = async (page) => {
  await account(page).click()
  await page.getByRole('menuitem', { name: 'Wyloguj' }).click()
}
async function newPage(ctx, label, { expectHttp400 = false, expectHttp403 = false } = {}) {
  const page = await ctx.newPage()
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    // The wrong-password scenario legitimately makes the browser log one 400 from the auth endpoint.
    if (expectHttp400 && /status of 400/.test(m.text())) return
    // A used or expired mail link makes the auth endpoint answer 403 (the app then shows LINK NIEAKTUALNY).
    if (expectHttp403 && /status of 403/.test(m.text())) return
    consoleErrors.push(`[${label}] ${m.text()}`)
  })
  page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror: ${e.message}`))
  return page
}
const newCtx = () => browser.newContext({ viewport: { width: 1440, height: 900 } })

async function shots(page, name) {
  for (const [w, h] of [[1440, 900], [375, 812]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${SHOTS}/${name}-${w}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
}

async function fillLogin(page, email, password) {
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
}

// A brand-new membership opens the welcome dialog over the app: dismiss it (no-op for accounts that were welcomed already).
async function dismissWelcome(page) {
  const btn = page.getByRole('button', { name: 'Przejdź do magazynu' })
  try { await btn.waitFor({ timeout: 8000 }) } catch { return }
  await btn.click()
  await page.locator('dialog[open]').waitFor({ state: 'detached', timeout: 5000 })
}

async function expectApp(page, name) {
  await account(page).waitFor({ timeout: 15000 })
  await page.getByText(name, { exact: false }).first().waitFor({ timeout: 5000 })
  await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 }) // room data loaded
}

async function mailLink(to, subjectPart) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()
    const m = (list.messages ?? []).find((x) => !subjectPart || x.Subject.toLowerCase().includes(subjectPart))
    if (m) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()
      // The first href is the button: a link to the app (/potwierdz or /nowe-haslo) carrying token_hash.
      const match = msg.HTML.match(/href="(https?:\/\/[^"]*\/(?:potwierdz|nowe-haslo)\?token_hash=[^"]*)"/)
      if (match) return match[1].replace(/&amp;/g, '&')
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`No mail with link for ${to}`)
}

// The visible copy-paste fallback URL (the span after "skopiuj do przeglądarki:"), HTML-unescaped.
async function mailTextLink(to, subjectPart) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()
    const m = (list.messages ?? []).find((x) => !subjectPart || x.Subject.toLowerCase().includes(subjectPart))
    if (m) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()
      const match = msg.HTML.match(/skopiuj do przeglądarki:\s*<br\s*\/?>\s*<span[^>]*>\s*(https?:\/\/[^<\s]+)\s*<\/span>/)
      if (match) return match[1].replace(/&amp;/g, '&')
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`No mail with text link for ${to}`)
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

async function sbSignedIn(email, password) {
  const c = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`sb sign-in ${email}: ${error.message}`)
  return c
}

const stamp = Date.now()
let inviteToken = null
let usedConfirmLink = null
let usedResetLink = null

// 1. Login / logout
await scenario('1 login and logout (Mateusz)', async () => {
  const ctx = await newCtx(); const page = await newPage(ctx, 's1')
  await page.goto(APP)
  await page.getByRole('heading', { name: 'LOGOWANIE' }).waitFor()
  await shots(page, '01-logowanie')
  await fillLogin(page, 'mateusz@studio-a.test', PASSWORD)
  await expectApp(page, 'Mateusz')
  await page.screenshot({ path: `${SHOTS}/01-app-mateusz.png` })
  // 6. reload keeps the session, never flashes the login screen
  let sawLogin = false
  await page.reload()
  const t0 = Date.now()
  while (Date.now() - t0 < 4000) {
    if (await page.getByRole('heading', { name: 'LOGOWANIE' }).count()) { sawLogin = true; break }
    if (await page.getByRole('button', { name: 'LISTA' }).count()) break
    await page.waitForTimeout(20)
  }
  await expectApp(page, 'Mateusz')
  if (sawLogin) throw new Error('login screen flashed after reload')
  console.log('OK    6 reload keeps session, no login flash')
  await signOut(page)
  await page.getByRole('heading', { name: 'LOGOWANIE' }).waitFor()
  await ctx.close()
})

// 2. Wrong password
await scenario('2 wrong password', async () => {
  const ctx = await newCtx(); const page = await newPage(ctx, 's2', { expectHttp400: true })
  await page.goto(APP)
  await fillLogin(page, 'mateusz@studio-a.test', 'zle-haslo-123')
  await page.getByRole('alert').filter({ hasText: 'Nieprawidłowy e-mail lub hasło.' }).waitFor()
  await ctx.close()
})

// 3. Sign-up + onboarding + create workspace
await scenario('3 sign-up, confirmation, create organization', async () => {
  const email = `e2e-${stamp}@nowa.test`
  const ctx = await newCtx(); const page = await newPage(ctx, 's3')
  await page.goto(APP)
  await page.getByRole('button', { name: 'Nie masz konta? Zarejestruj się' }).click()
  await page.getByRole('heading', { name: 'REJESTRACJA' }).waitFor()
  await shots(page, '02-rejestracja')
  await page.getByLabel('Imię').fill('Ewa E2E')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('checkbox', { name: /Akceptuję Regulamin/ }).check()
  await page.getByRole('button', { name: 'Załóż konto' }).click()
  await page.getByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' }).waitFor()
  await page.getByText(email).waitFor()
  await shots(page, '03-sprawdz-skrzynke')
  const link = await mailLink(email, 'potwierdź')
  await page.goto(link)
  await page.getByRole('heading', { name: 'DOŁĄCZ DO ORGANIZACJI' }).waitFor({ timeout: 15000 })
  if (page.url().includes('token_hash')) throw new Error('token_hash not stripped from URL')
  await shots(page, '04-onboarding')
  await page.getByLabel('Nazwa organizacji').fill('Studio E2E')
  await page.getByRole('button', { name: 'Utwórz' }).click()
  await expectApp(page, 'Ewa')
  await dismissWelcome(page)
  await ctx.close()
  usedConfirmLink = link
})

// 3b. The same confirmation link, already used, opened in a fresh browser (no session).
await scenario('3b used confirmation link in a fresh browser', async () => {
  if (!usedConfirmLink) throw new Error('scenario 3 gave no link')
  const ctx = await newCtx(); const page = await newPage(ctx, 's3b', { expectHttp403: true })
  await page.goto(usedConfirmLink)
  await page.getByRole('heading', { name: 'LINK NIEAKTUALNY' }).waitFor({ timeout: 15000 })
  await ctx.close()
})

// 4. Invite link. The confirmation link is opened in a second tab of the same browser context (shared localStorage),
//    which is what happens when the mail client opens the link in a new tab.
await scenario('4 invite link across tabs', async () => {
  const admin = await sbSignedIn('mateusz@studio-a.test', PASSWORD)
  try {
  const { data, error } = await admin.rpc('create_invite_link')
  if (error || !data?.ok) throw new Error(`create_invite_link failed: ${error?.message ?? JSON.stringify(data)}`)
  inviteToken = data.token
  const email = `e2e-join-${stamp}@nowa.test`
  const ctx = await newCtx(); const page = await newPage(ctx, 's4')
  await page.goto(`${APP}/?join=${inviteToken}`)
  if (page.url().includes('join=')) throw new Error('join token not stripped from URL')
  await page.getByRole('button', { name: 'Nie masz konta? Zarejestruj się' }).click()
  await page.getByLabel('Imię').fill('Jan Dołączający')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('checkbox', { name: /Akceptuję Regulamin/ }).check()
  await page.getByRole('button', { name: 'Załóż konto' }).click()
  await page.getByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' }).waitFor()
  const link = await mailLink(email, 'potwierdź')
  const tab2 = await newPage(ctx, 's4-tab2')
  await tab2.goto(link)
  await tab2.getByRole('heading', { name: 'DOŁĄCZ DO ORGANIZACJI' }).waitFor({ timeout: 15000 })
  const codeValue = await tab2.getByLabel('Kod zaproszenia').inputValue()
  let prefillProblem = null
  if (!codeValue.includes(inviteToken)) {
    prefillProblem = `code field not prefilled (got "${codeValue}")`
    // Keep going (paste the token by hand) so the rest of the join flow is still verified.
    await tab2.getByLabel('Kod zaproszenia').fill(inviteToken)
  }
  await shots(tab2, '05-onboarding-kod')
  await tab2.getByRole('button', { name: 'Dołącz', exact: true }).last().click()
  await expectApp(tab2, 'Jan')
  await dismissWelcome(tab2)
  const user = await sbSignedIn(email, PASSWORD)
  const { data: { user: me0 } } = await user.auth.getUser()
  const { data: m, error: me } = await user.from('memberships').select('role, workspaces(name)').eq('user_id', me0.id)
  if (me) throw new Error(me.message)
  const wsName = m?.[0]?.workspaces?.name
  if (m?.length !== 1 || m[0].role !== 'member' || !/Studio A/i.test(wsName ?? '')) {
    throw new Error(`unexpected membership: ${JSON.stringify(m)}`)
  }
  await ctx.close()
  if (prefillProblem) throw new Error(prefillProblem)
  } finally {
    // Leave no active invite link behind (it would block other tests that insert one).
    await admin.rpc('revoke_invite_link')
  }
})

// 4b. Invite link, confirmation opened on another "device" (new context, no shared localStorage): join must travel via `next`.
await scenario('4b invite link confirmed on another device', async () => {
  const admin = await sbSignedIn('mateusz@studio-a.test', PASSWORD)
  try {
    const { data, error } = await admin.rpc('create_invite_link')
    if (error || !data?.ok) throw new Error(`create_invite_link failed: ${error?.message ?? JSON.stringify(data)}`)
    const token = data.token
    const email = `e2e-join2-${stamp}@nowa.test`
    const ctx = await newCtx(); const page = await newPage(ctx, 's4b')
    await page.goto(`${APP}/?join=${token}`)
    await page.getByRole('button', { name: 'Nie masz konta? Zarejestruj się' }).click()
    await page.getByLabel('Imię').fill('Jan Drugi')
    await page.getByLabel('E-mail').fill(email)
    await page.getByLabel('Hasło').fill(PASSWORD)
    await page.getByRole('checkbox', { name: /Akceptuję Regulamin/ }).check()
    await page.getByRole('button', { name: 'Załóż konto' }).click()
    await page.getByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' }).waitFor()
    const link = await mailLink(email, 'potwierdź')
    await ctx.close()
    const ctx2 = await newCtx(); const other = await newPage(ctx2, 's4b-other')
    await other.goto(link)
    await other.getByRole('heading', { name: 'DOŁĄCZ DO ORGANIZACJI' }).waitFor({ timeout: 15000 })
    const codeValue = await other.getByLabel('Kod zaproszenia').inputValue()
    if (!codeValue.includes(token)) throw new Error(`code field not prefilled on another device (got "${codeValue}")`)
    await ctx2.close()

    // Same flow, but the confirmation is opened through the visible copy-paste fallback link from the mail.
    const email2 = `e2e-join3-${stamp}@nowa.test`
    const ctx3 = await newCtx(); const page3 = await newPage(ctx3, 's4b-text')
    await page3.goto(`${APP}/?join=${token}`)
    await page3.getByRole('button', { name: 'Nie masz konta? Zarejestruj się' }).click()
    await page3.getByLabel('Imię').fill('Jan Trzeci')
    await page3.getByLabel('E-mail').fill(email2)
    await page3.getByLabel('Hasło').fill(PASSWORD)
    await page3.getByRole('checkbox', { name: /Akceptuję Regulamin/ }).check()
    await page3.getByRole('button', { name: 'Załóż konto' }).click()
    await page3.getByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' }).waitFor()
    const textLink = await mailTextLink(email2, 'potwierdź')
    await ctx3.close()
    const ctx4 = await newCtx(); const other2 = await newPage(ctx4, 's4b-text-other')
    await other2.goto(textLink)
    await other2.getByRole('heading', { name: 'DOŁĄCZ DO ORGANIZACJI' }).waitFor({ timeout: 15000 })
    const codeValue2 = await other2.getByLabel('Kod zaproszenia').inputValue()
    if (!codeValue2.includes(token)) throw new Error(`code field not prefilled via the fallback text link (got "${codeValue2}")`)
    await ctx4.close()
  } finally {
    await admin.rpc('revoke_invite_link')
  }
})

// 6. Legal pages without signing in
await scenario('6 legal pages without signing in', async () => {
  const ctx = await browser.newContext()
  const page = await newPage(ctx, 'legal')
  for (const [path, heading] of [['/regulamin', 'Regulamin Gear Room'], ['/polityka-prywatnosci', 'Polityka prywatności Gear Room']]) {
    await page.goto(APP + path)
    await page.getByRole('heading', { level: 1, name: heading }).waitFor({ timeout: 10000 })
    if (!(await page.getByText('gearroom.powiadomienia@gmail.com').first().isVisible())) throw new Error(`${path}: contact missing`)
  }
  await page.getByRole('link', { name: /Wróć do Gear Room/ }).click()
  await page.getByRole('heading', { name: 'LOGOWANIE' }).waitFor({ timeout: 10000 })
  await ctx.close()
  console.log('OK    6 /regulamin and /polityka-prywatnosci open without signing in; back link returns to login')
})

// 5. Password reset for Ola
await scenario('5 password reset (Ola)', async () => {
  const email = 'ola@studio-b.test'
  const ctx = await newCtx(); const page = await newPage(ctx, 's5')
  await page.goto(APP)
  await page.getByRole('button', { name: 'Nie pamiętasz hasła?' }).click()
  await page.getByRole('heading', { name: 'RESET HASŁA' }).waitFor()
  await page.getByLabel('E-mail').fill(email)
  await page.getByRole('button', { name: 'Wyślij link' }).click()
  await page.getByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' }).waitFor()
  const link = await mailLink(email, 'hasło')
  await page.goto(link)
  await page.getByRole('heading', { name: 'NOWE HASŁO' }).waitFor({ timeout: 15000 })
  if (page.url().includes('token_hash')) throw new Error('token_hash not stripped from URL')
  usedResetLink = link
  await shots(page, '06-nowe-haslo')
  await page.getByLabel('Hasło').fill(NEW_PASSWORD)
  await page.getByRole('button', { name: 'Ustaw hasło' }).click()
  // after updating, the session stays open and the app shows up
  await account(page).waitFor({ timeout: 15000 })
  await signOut(page)
  await page.getByRole('heading', { name: 'LOGOWANIE' }).waitFor()
  await fillLogin(page, email, NEW_PASSWORD)
  await expectApp(page, 'Ola')
  await ctx.close()
})

// 5b. The reset link, already used, in a fresh browser.
await scenario('5b used reset link', async () => {
  if (!usedResetLink) throw new Error('scenario 5 gave no link')
  const ctx = await newCtx(); const page = await newPage(ctx, 's5b', { expectHttp403: true })
  await page.goto(usedResetLink)
  await page.getByRole('heading', { name: 'LINK NIEAKTUALNY' }).waitFor({ timeout: 15000 })
  await ctx.close()
})

// Restore Ola's password so the seed stays consistent (also when scenario 5 failed half-way).
try {
  for (const pw of [NEW_PASSWORD, PASSWORD]) {
    const c = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } })
    const { error } = await c.auth.signInWithPassword({ email: 'ola@studio-b.test', password: pw })
    if (!error) {
      if (pw !== PASSWORD) await c.auth.updateUser({ password: PASSWORD })
      break
    }
  }
} catch (e) {
  console.log(`WARN  could not restore Ola's password: ${e.message}`)
}

await browser.close()
console.log(consoleErrors.length ? `\nConsole errors (${consoleErrors.length}):\n${consoleErrors.join('\n')}` : '\nConsole errors: none')
if (failures.length || consoleErrors.length) {
  console.log(`\nFAILED: ${failures.join(', ') || '(console errors only)'}`)
  process.exit(1)
}
console.log('\nAll scenarios OK')
console.log('Reminder: run `npx supabase db reset` before `npm run db:test` (E2E leaves e2e users and workspaces).')
