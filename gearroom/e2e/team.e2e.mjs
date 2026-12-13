// E2E for the Team tab: members and their gear, invitations, join link, removal, roles, mobile.
// Run manually (not part of `npm test`): needs `npm run dev` on :5173 (with .env.local), local Supabase seeded and Mailpit (:54324).
//   npx supabase db reset && npm run e2e:team
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs), SHOTS_DIR (screenshots dir), APP_URL, MAILPIT_URL.
// Side effects: FX3 loan, new member nowa@nowa.test, Zosia joins Studio A, Piotrek removed. `npx supabase db reset` restores the seed.
// The clipboard is not granted: "Kopiuj" falls back to the manual-copy path, which these scenarios do not depend on.
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const APP = process.env.APP_URL ?? 'http://localhost:5173'
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gearroom-e2e-team')
const PASSWORD = 'gearroom-dev'
const NEW_EMAIL = 'nowa@nowa.test'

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

// Seed precondition: Studio A has exactly 3 assets, 3 members and no active loan, and no Nowa account exists yet
// (not even an unconfirmed one from an interrupted run).
{
  const c = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
  const { error: se } = await c.auth.signInWithPassword({ email: 'mateusz@studio-a.test', password: PASSWORD })
  if (se) { console.error(`Cannot sign in as Mateusz (${se.message}). Run \`npx supabase db reset\` first.`); process.exit(2) }
  const assets = await c.from('assets').select('id')
  const members = await c.from('memberships').select('user_id')
  const loans = await c.from('loans').select('id').is('returned_at', null)
  if (loans.error || loans.data?.length !== 0) {
    console.error(`Studio A should have no active loans (has ${loans.data?.length ?? '?'}). Run \`npx supabase db reset\` first.`)
    process.exit(2)
  }
  if (assets.error || assets.data?.length !== 3 || members.error || members.data?.length !== 3) {
    console.error(`Studio A should have exactly 3 assets and 3 members (has ${assets.data?.length ?? '?'} / ${members.data?.length ?? '?'}). Run \`npx supabase db reset\` first.`)
    process.exit(2)
  }
  const { error: ne } = await createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
    .auth.signInWithPassword({ email: NEW_EMAIL, password: PASSWORD })
  // Only "Invalid login credentials" means the account is absent; "Email not confirmed" means a half-finished run.
  if (!ne || !/invalid login credentials/i.test(ne.message)) {
    console.error(`${NEW_EMAIL} already exists${ne ? ` (${ne.message})` : ''}. Run \`npx supabase db reset\` first.`)
    process.exit(2)
  }
}

const consoleErrors = []
const failures = []
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let current = '-'


// Signing out lives in the menu under the avatar.
const account = (page) => page.getByRole('button', { name: 'Konto', exact: true })
const signOut = async (page) => {
  await account(page).click()
  await page.getByRole('menuitem', { name: 'Wyloguj' }).click()
}
async function newPage(label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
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
    await page.screenshot({ path: `${SHOTS}/${name}-${w}.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
}

async function login(page, email) {
  await page.goto(APP)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Hasło').fill(PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  // Accounts without an organisation land on onboarding, which has its own „Wyloguj” link and no avatar menu.
  await account(page).or(page.getByRole('button', { name: 'Wyloguj', exact: true })).first().waitFor({ timeout: 15000 })
}
async function loginApp(page, email) {
  await login(page, email)
  await page.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
}
const goList = (page) => page.getByRole('button', { name: 'LISTA' }).click()
const people = (page) => page.getByRole('list', { name: 'Osoby' })
const goTeam = async (page) => {
  await page.getByRole('button', { name: 'ZESPÓŁ' }).click()
  await people(page).waitFor({ timeout: 10000 })
}
/** A person's row (the whole row is a button whose name starts with the person's name). */
const person = (page, who) => people(page).getByRole('button', { name: new RegExp(`^${who}`) })
/** The details panel: docked side column on desktop, bottom sheet on a phone. */
const panel = (page) => page.locator('.side-panel, .bottom-sheet')
async function openPerson(page, who) {
  await person(page, who).waitFor({ timeout: 10000 })
  await person(page, who).click()
  await panel(page).getByRole('heading', { level: 2, name: who, exact: true }).first().waitFor({ timeout: 10000 })
}
const row = (page, text) => page.getByRole('row').filter({ hasText: text })
const card = (page, code) => page.getByRole('region', { name: `Karta ${code}` })
const dialog = (page) => page.getByRole('dialog')

async function openAsset(page, text) {
  await goList(page)
  await row(page, text).first().waitFor({ timeout: 10000 })
  await row(page, text).first().click()
}

async function mailLink(to, subjectPart) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()
    const m = (list.messages ?? []).find((x) => !subjectPart || x.Subject.toLowerCase().includes(subjectPart))
    if (m) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()
      // The mail button links to the app (/potwierdz or /nowe-haslo) carrying token_hash.
      const match = msg.HTML.match(/href="(https?:\/\/[^"]*\/(?:potwierdz|nowe-haslo)\?token_hash=[^"]*)"/)
      if (match) return match[1].replace(/&amp;/g, '&')
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`No mail with link for ${to}`)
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

let mateusz, piotrek, albert, oldLink, newLink

await scenario('1 Piotrek checks out FX3, Albert (member) sees it in ZESPÓŁ without admin sections', async () => {
  piotrek = await newPage('piotrek')
  await loginApp(piotrek, 'piotrek@studio-a.test')
  await openAsset(piotrek, 'Sony FX3')
  await card(piotrek, 'GR-0001').getByRole('button', { name: 'Pobierz', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź pobranie' }).click()
  await card(piotrek, 'GR-0001').getByRole('status').filter({ hasText: 'Pobrano.' }).waitFor({ timeout: 10000 })

  albert = await newPage('albert')
  await loginApp(albert, 'albert@studio-a.test')
  await goTeam(albert)
  await albert.getByRole('heading', { name: 'Przegląd zespołu' }).waitFor()
  await albert.getByRole('list', { name: 'Podsumowanie' }).getByText('1 szt. poza magazynem').waitFor({ timeout: 10000 })
  // Holders first: Piotrek's row is the first one, with the count tag and the longest-held gear.
  await person(albert, 'Piotrek').waitFor({ timeout: 10000 })
  const firstName = await people(albert).locator('.team-row__name').first().textContent()
  if (firstName !== 'Piotrek') throw new Error(`first row is ${firstName}, not Piotrek`)
  await person(albert, 'Piotrek').getByText('1 szt.').waitFor()
  await person(albert, 'Piotrek').getByText('Sony FX3 · od dziś').waitFor()
  if (await albert.getByRole('button', { name: '+ Zaproś osobę' }).count()) throw new Error('member sees + Zaproś osobę')
  if (await albert.getByRole('button', { name: 'Link do dołączenia' }).count()) throw new Error('member sees Link do dołączenia')
  if (await people(albert).getByText(/^zaproszenie · /).count()) throw new Error('member sees pending invitations')
  await openPerson(albert, 'Piotrek')
  if (await panel(albert).getByRole('button', { name: 'Usuń z zespołu' }).count()) throw new Error('member sees removal')
  if (await panel(albert).getByRole('combobox').count()) throw new Error('member sees the role select')
  await panel(albert).getByText('MA TERAZ · 1').waitFor()
  // Loan history of a person with an open loan, loaded as soon as the card opens.
  await panel(albert).getByText(/^Sony FX3 · GR-0001 · od \d{2}\.\d{2}\.\d{4} \(w użyciu\)$/).waitFor({ timeout: 10000 })
  await shots(albert, 'team-member')
  await panel(albert).getByRole('button', { name: 'Pokaż Sony FX3' }).click()
  await card(albert, 'GR-0001').waitFor({ timeout: 10000 })
})

await scenario('2 Mateusz invites a new account, which joins from onboarding and appears in the list', async () => {
  mateusz = await newPage('mateusz')
  await loginApp(mateusz, 'mateusz@studio-a.test')
  await goTeam(mateusz)
  await mateusz.getByRole('button', { name: '+ Zaproś osobę' }).click()
  await panel(mateusz).getByLabel('E-mail').fill(NEW_EMAIL)
  await panel(mateusz).getByRole('button', { name: 'Zaproś' }).click()
  // A sent invitation opens its card with the text to copy.
  await panel(mateusz).getByRole('heading', { level: 2, name: NEW_EMAIL }).waitFor({ timeout: 10000 })
  const text = await panel(mateusz).getByLabel('Tekst zaproszenia').inputValue()
  if (!text.includes(NEW_EMAIL) || !text.includes('Studio A') || !text.includes('Gear Room')) throw new Error(`unexpected invitation text: ${text}`)
  await people(mateusz).getByText(NEW_EMAIL).waitFor({ timeout: 10000 })
  await mateusz.getByText('1 zaproszenie czeka').waitFor()
  await openPerson(mateusz, 'Piotrek')
  await panel(mateusz).getByLabel('Rola').waitFor()
  await panel(mateusz).getByText(/\(w użyciu\)$/).waitFor({ timeout: 10000 })
  await shots(mateusz, 'team-admin')

  const ctxPage = await newPage('nowa')
  await ctxPage.goto(APP)
  await ctxPage.getByRole('button', { name: 'Nie masz konta? Zarejestruj się' }).click()
  await ctxPage.getByLabel('Imię').fill('Nowa Osoba')
  await ctxPage.getByLabel('E-mail').fill(NEW_EMAIL)
  await ctxPage.getByLabel('Hasło').fill(PASSWORD)
  await ctxPage.getByRole('checkbox', { name: /Akceptuję Regulamin/ }).check()
  await ctxPage.getByRole('button', { name: 'Załóż konto' }).click()
  await ctxPage.getByRole('heading', { name: 'SPRAWDŹ SKRZYNKĘ' }).waitFor()
  await ctxPage.goto(await mailLink(NEW_EMAIL, 'potwierdź'))
  await ctxPage.getByRole('heading', { name: 'DOŁĄCZ DO ORGANIZACJI' }).waitFor({ timeout: 15000 })
  await ctxPage.getByText(/Studio A · uczestnik/).waitFor({ timeout: 10000 })
  await ctxPage.getByRole('button', { name: 'Dołącz do Studio A' }).click()
  await ctxPage.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })

  await mateusz.reload()
  await goTeam(mateusz)
  await person(mateusz, 'Nowa Osoba').waitFor({ timeout: 10000 })
  // Her e-mail now shows as the subline of her member row; no invitation row may be left.
  if (await people(mateusz).locator('.team__item--pending').filter({ hasText: NEW_EMAIL }).count()) throw new Error('accepted invitation still pending')
})

await scenario('3 new join link invalidates the old one (Zosia without organisation)', async () => {
  await mateusz.getByRole('button', { name: 'Link do dołączenia' }).click()
  await panel(mateusz).getByRole('button', { name: 'Utwórz link' }).click()
  const field = mateusz.locator('input[aria-label="Link do dołączenia"]')
  await field.waitFor({ timeout: 10000 })
  oldLink = await field.inputValue()
  if (!/\/\?join=\S+$/.test(oldLink)) throw new Error(`unexpected link: ${oldLink}`)
  await mateusz.getByText(/Ważny do \d{2}\.\d{2}\.\d{4}/).waitFor()
  await panel(mateusz).getByRole('button', { name: 'Nowy link' }).click()
  await mateusz.waitForFunction((prev) => {
    const el = document.querySelector('input[aria-label="Link do dołączenia"]')
    return el && el.value !== prev
  }, oldLink, { timeout: 10000 })
  newLink = await field.inputValue()

  const zosia = await newPage('zosia')
  await login(zosia, 'zosia@nowa.test')
  await zosia.getByRole('heading', { name: 'DOŁĄCZ DO ORGANIZACJI' }).waitFor({ timeout: 15000 })
  await zosia.getByLabel('Kod zaproszenia').fill(oldLink)
  await zosia.getByRole('button', { name: 'Dołącz', exact: true }).last().click()
  await zosia.getByRole('alert').filter({ hasText: 'Zaproszenie lub kod jest nieważny albo wygasł.' }).waitFor({ timeout: 10000 })
  await zosia.getByLabel('Kod zaproszenia').fill(newLink)
  await zosia.getByRole('button', { name: 'Dołącz', exact: true }).last().click()
  await zosia.getByRole('button', { name: 'LISTA' }).waitFor({ timeout: 15000 })
})

await scenario('4 removal blocked by FX3 loan, allowed after return; Piotrek lands on onboarding', async () => {
  await mateusz.reload()
  await goTeam(mateusz)
  await person(mateusz, 'Zosia').waitFor({ timeout: 10000 })
  await openPerson(mateusz, 'Piotrek')
  await panel(mateusz).getByRole('button', { name: 'Usuń z zespołu' }).click()
  await dialog(mateusz).getByText('Usunąć Piotrek z zespołu?').waitFor()
  await dialog(mateusz).getByText('Ta osoba straci dostęp do magazynu Studio A.').waitFor()
  await dialog(mateusz).getByRole('button', { name: 'Usuń z zespołu' }).click()
  await panel(mateusz).getByRole('alert').filter({ hasText: 'Najpierw zwróć sprzęt: Sony FX3.' }).waitFor({ timeout: 10000 })

  await openAsset(piotrek, 'Sony FX3')
  await card(piotrek, 'GR-0001').getByRole('button', { name: 'Zwróć', exact: true }).click()
  await dialog(piotrek).getByRole('button', { name: 'Potwierdź zwrot' }).click()
  await dialog(piotrek).waitFor({ state: 'detached', timeout: 10000 })

  // After the return Piotrek holds nothing: a quiet „—” in the row, „Nic nie ma przy sobie.” in the card.
  await mateusz.reload()
  await goTeam(mateusz)
  await person(mateusz, 'Piotrek').getByText('—', { exact: true }).waitFor({ timeout: 10000 })
  if (await person(mateusz, 'Piotrek').getByText(/szt\./).count()) throw new Error('returned gear still counted')
  await mateusz.getByText('Cały sprzęt w magazynie').waitFor()
  await openPerson(mateusz, 'Piotrek')
  await panel(mateusz).getByText('Nic nie ma przy sobie.').waitFor()

  // Albert (member) sees the finished loan in Piotrek's history, no longer "(w użyciu)".
  await albert.reload()
  await goTeam(albert)
  await openPerson(albert, 'Piotrek')
  const finished = /^Sony FX3 · GR-0001 · \d{2}\.\d{2}\.\d{4} → \d{2}\.\d{2}\.\d{4}$/
  await panel(albert).getByText(finished).waitFor({ timeout: 10000 })
  if (await panel(albert).getByText('(w użyciu)').count()) throw new Error('returned loan still "w użyciu"')
  await assertNoHorizontalOverflow(albert, 'history 1440')
  await assertPanelFits(albert, 'history panel 1440')
  await shots(albert, 'team-history')
  await albert.setViewportSize({ width: 375, height: 812 })
  await albert.waitForTimeout(300)
  await assertNoHorizontalOverflow(albert, 'history 375')
  await assertPanelFits(albert, 'history sheet 375')
  await albert.setViewportSize({ width: 1440, height: 900 })

  await panel(mateusz).getByRole('button', { name: 'Usuń z zespołu' }).click()
  await dialog(mateusz).getByRole('button', { name: 'Usuń z zespołu' }).click()
  await person(mateusz, 'Piotrek').waitFor({ state: 'detached', timeout: 10000 })
  // The card closed with the person.
  await mateusz.getByRole('heading', { name: 'Przegląd zespołu' }).waitFor({ timeout: 10000 })

  await piotrek.reload()
  await piotrek.getByRole('heading', { name: 'DOŁĄCZ DO ORGANIZACJI' }).waitFor({ timeout: 15000 })
})

await scenario('5 sole admin cannot demote themself', async () => {
  await openPerson(mateusz, 'Mateusz')
  const select = panel(mateusz).getByLabel('Rola')
  await select.selectOption('member')
  await panel(mateusz).getByRole('alert').filter({ hasText: 'Zespół musi mieć co najmniej jednego admina.' }).waitFor({ timeout: 10000 })
  if ((await select.inputValue()) !== 'admin') throw new Error('select did not stay on admin')
  await mateusz.reload()
  await goTeam(mateusz)
  await openPerson(mateusz, 'Mateusz')
  if ((await panel(mateusz).getByLabel('Rola').inputValue()) !== 'admin') throw new Error('role changed in the database')
})

/** The open card fits its panel (side column or sheet body): no horizontal scroll inside it. */
async function assertPanelFits(page, label) {
  const m = await page.evaluate(() => {
    const el = document.querySelector('.side-panel, .bottom-sheet__body')
    return el ? { s: el.scrollWidth, c: el.clientWidth } : null
  })
  if (!m) throw new Error(`${label}: no panel`)
  if (m.s > m.c) throw new Error(`${label}: horizontal overflow in the panel (${m.s} > ${m.c})`)
}

/**
 * Horizontal overflow inside the real scroller (.app-shell__main; .app-shell itself clips with overflow-x: hidden).
 * Only visible content counts: the 3D scene stays mounted with visibility:hidden outside EXPLORE and its canvas follows
 * a viewport resize a few frames late. Polled until it holds (or the time is up), so a layout still settling after
 * setViewportSize is not reported, while a real overflow (e.g. a 594 px grid in a 420 px main) never settles.
 */
async function assertNoHorizontalOverflow(page, label) {
  let m
  for (let i = 0; i < 20; i++) {
    m = await page.evaluate(() => {
      const main = document.querySelector('.app-shell__main')
      const right = main.getBoundingClientRect().right
      const out = [...main.querySelectorAll('*')]
        .filter((el) => !el.closest('.app-shell__scene') && getComputedStyle(el).visibility !== 'hidden')
        .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > right + 0.5 })
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`)
      const s = Math.max(0, ...[...main.children].filter((el) => !el.classList.contains('app-shell__scene')).map((el) => el.scrollWidth))
      return { s, c: main.clientWidth, out: [...new Set(out)].slice(0, 5) }
    })
    if (m.s <= m.c && !m.out.length) return
    await page.waitForTimeout(100)
  }
  throw new Error(`${label}: horizontal overflow in main (content scrollWidth ${m.s} > clientWidth ${m.c}; past the edge: ${m.out.join(', ') || '-'})`)
}

await scenario('6 mobile 375x812 and tablet 800x1000 (next to the side panel): Team tab without horizontal scroll', async () => {
  await mateusz.setViewportSize({ width: 375, height: 812 })
  await mateusz.waitForTimeout(300)
  await mateusz.getByRole('button', { name: 'ZESPÓŁ' }).click()
  await people(mateusz).waitFor()
  await assertNoHorizontalOverflow(mateusz, '375')
  // Close the card left open by scenario 5 (it became a sheet on resize), so the next one opens a fresh sheet.
  if (await mateusz.locator('.bottom-sheet').count()) {
    await mateusz.getByRole('button', { name: 'Zamknij panel' }).click()
    await mateusz.locator('.bottom-sheet').waitFor({ state: 'detached' })
  }
  // A row opens the bottom sheet; Escape closes it and returns focus to the row.
  await person(mateusz, 'Albert').focus()
  await mateusz.keyboard.press('Enter')
  const sheet = mateusz.locator('.bottom-sheet')
  await sheet.getByText('albert@studio-a.test').waitFor({ timeout: 10000 })
  await assertPanelFits(mateusz, 'sheet 375')
  await mateusz.screenshot({ path: `${SHOTS}/team-admin-mobile-final.png`, fullPage: true })
  await mateusz.keyboard.press('Escape')
  await sheet.waitFor({ state: 'detached', timeout: 10000 })
  const focused = await mateusz.evaluate(() => {
    const el = document.activeElement
    return { row: el?.closest('.team-row')?.querySelector('.team-row__name')?.textContent ?? '', tag: el ? `${el.tagName}.${el.className}` : '-' }
  })
  if (!focused.row.startsWith('Albert')) throw new Error(`focus did not return to the row (on: ${focused.tag})`)
  await mateusz.setViewportSize({ width: 800, height: 1000 })
  await mateusz.waitForTimeout(300)
  await assertNoHorizontalOverflow(mateusz, '800')
  await openPerson(mateusz, 'Mateusz')
  await panel(mateusz).getByRole('button', { name: 'Usuń z zespołu' }).waitFor()
  await assertPanelFits(mateusz, 'panel 800')
  await mateusz.screenshot({ path: `${SHOTS}/team-admin-800.png`, fullPage: true })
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
