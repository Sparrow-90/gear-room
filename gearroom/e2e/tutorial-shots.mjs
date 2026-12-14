// Tutorial screenshots (public/tutorial/<id>-<desktop|mobile>.webp) taken from the DEMO data (fictional Studio A; no accounts, no network
// except the local Vite server this script starts itself in demo mode). Regenerate with `npm run shots:tutorial`.
// Env: PLAYWRIGHT_CORE (path to playwright-core/index.mjs), OUT_DIR (default public/tutorial), DEBUG_DIR (also write full-viewport PNGs).
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = process.env.OUT_DIR ?? join(ROOT, 'public/tutorial')
const DEBUG = process.env.DEBUG_DIR
const PORT = 5175
const APP = `http://localhost:${PORT}`
const MAX_BYTES = 60 * 1024
const HIGHLIGHT_CSS = '[data-shot-hl]{outline:3px solid #e8743b!important;outline-offset:2px!important}'

let chromium
try {
  ;({ chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core'))
} catch {
  console.error('playwright-core not found. Set PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs (or install playwright-core).')
  process.exit(2)
}
mkdirSync(OUT, { recursive: true })
if (DEBUG) mkdirSync(DEBUG, { recursive: true })

// Own Vite server in demo mode: empty Supabase env in the process env wins over .env files.
// Spawned directly with node (not via npx), so killing it really stops the server and frees the port.
const vite = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort', '--bypass-lock'], {
  cwd: ROOT,
  env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let viteLog = ''
vite.stdout.on('data', (d) => { viteLog += d })
vite.stderr.on('data', (d) => { viteLog += d })
let browser
const cleanup = () => { try { vite.kill('SIGTERM') } catch { /* already gone */ } }
process.on('exit', cleanup)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { cleanup(); process.exit(130) })
const fail = async (code, msg) => { console.error(msg); await browser?.close().catch(() => {}); cleanup(); process.exit(code) }

try {
  for (let i = 0; ; i++) {
    if (vite.exitCode !== null) await fail(1, `Vite exited:\n${viteLog}`)
    try { if ((await fetch(APP)).ok) break } catch { /* not up yet */ }
    if (i > 100) await fail(1, `Vite did not start:\n${viteLog}`)
    await new Promise((r) => setTimeout(r, 300))
  }

  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const sizes = []

  const toWebp = async (page, png) => {
    const b64 = await page.evaluate(async (b) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width; c.height = img.height
      c.getContext('2d').drawImage(img, 0, 0)
      return c.toDataURL('image/webp', 0.8).split(',')[1]
    }, png.toString('base64'))
    return Buffer.from(b64, 'base64')
  }

  const run = async (variant, viewport, shots) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.clock.setFixedTime(new Date(2026, 11, 1, 10, 0, 0)) // fixed „now”: reproducible timestamps in the shots
    await page.addInitScript(() => { try { sessionStorage.clear() } catch { /* ignore */ } })
    await page.goto(APP)
    try { await page.getByRole('button', { name: 'Reset demo' }).waitFor({ timeout: 15000 }) } catch { await fail(2, 'to nie jest tryb demo (brak przycisku „Reset demo”)') }
    await page.waitForSelector('canvas', { timeout: 30000 })
    await page.addStyleTag({ content: HIGHLIGHT_CSS })
    const store = (fn, arg) => page.evaluate(`(${fn.toString()})(window.__gearStore, ${JSON.stringify(arg ?? null)})`)
    const settle = (ms = 1500) => page.waitForTimeout(ms)
    const mark = (selector) => page.evaluate((s) => {
      document.querySelectorAll('[data-shot-hl]').forEach((e) => e.removeAttribute('data-shot-hl'))
      if (s) document.querySelector(s)?.setAttribute('data-shot-hl', '')
    }, selector)
    const box = async (selector) => (await page.locator(selector).first().boundingBox())
    const ctxApi = { page, store, settle, mark, box, viewport }

    await store((s) => { s.getState().resetDemo(); s.getState().setCurrentUser('u-admin') })
    await page.locator('.topbar__user select').selectOption({ label: 'Ola' }).catch(() => {})
    await settle(2500)

    for (const [id, setup] of Object.entries(shots)) {
      const clip = await setup(ctxApi)
      await settle(1200)
      await page.mouse.move(0, 0)
      await settle(300)
      if (DEBUG) await page.screenshot({ path: join(DEBUG, `${id}-${variant}.png`) })
      const png = await page.screenshot({ clip })
      const webp = await toWebp(page, png)
      const file = join(OUT, `${id}-${variant}.webp`)
      writeFileSync(file, webp)
      sizes.push([`${id}-${variant}.webp`, `${clip.width}x${clip.height}`, webp.length])
    }
    await ctx.close()
  }

  // Highlights (orange outline) the first button inside `scope` whose text is exactly `text`; returns its box.
  const hl = async (page, scope, text) => {
    await page.evaluate(([sc, t]) => {
      document.querySelectorAll('[data-shot-hl]').forEach((e) => e.removeAttribute('data-shot-hl'))
      const b = [...document.querySelectorAll(`${sc} button`)].find((x) => x.textContent.trim().startsWith(t))
      if (!b) throw new Error(`button ${t} not found in ${sc}`)
      b.setAttribute('data-shot-hl', '')
      b.scrollIntoView({ block: 'center' })
    }, [scope, text])
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
    await page.waitForTimeout(500)
    return page.locator('[data-shot-hl]').boundingBox()
  }

  // Welcome shot: a furnished example studio (every fixture type, gear on most slots), built in a session of its own
  // through the store (enterBuild -> add/move fixtures -> saveBuild; createAsset), so the other shots keep the plain demo seed.
  const FIXTURES = [ // [type, x, z] of the target centre (move snaps to the grid / wall)
    ['cabinet', 0.5, -2.75], ['table', -2.75, 1.5], ['case', 3.5, -2.75], ['hanger', -3.85, -1.75], ['pegboard', -3.9, 0.1],
  ]
  const GEAR = { // slot id -> [name, category]
    'A-3-1': ['Sony FX6', 'camera'], 'A-3-2': ['Blackmagic Pocket 6K', 'camera'], 'A-3-3': ['Zoom F6', 'recorder'],
    'A-2-3': ['Sigma 18-35 Art', 'lens'], 'A-1-2': ['V-mount Core SWX', 'battery'],
    'C-4-1': ['Sennheiser EW 112', 'wireless'], 'C-4-2': ['Sennheiser EW 112', 'wireless'],
    'C-3-1': ['Sennheiser MKH 416', 'microphone'], 'C-3-2': ['Rode VideoMic Pro', 'microphone'],
    'C-2-1': ['V-mount Core SWX', 'battery'], 'C-2-2': ['Anton Bauer Titon', 'battery'],
    'C-1-1': ['Smallrig Matte Box', 'accessory'], 'C-1-2': ['Aputure Amaran 200x', 'light'],
    'D-1-1': ['Sony A7S III', 'camera'], 'D-1-2': ['Sony 85 f/1.4 GM', 'lens'],
    'E-1-1': ['Zeiss CP.3 50', 'lens'], 'E-1-2': ['Zeiss CP.3 85', 'lens'],
    'F-1-1': ['Manfrotto 1004BAC', 'light_stand'], 'F-1-2': ['Manfrotto 1004BAC', 'light_stand'], 'F-1-3': ['Avenger A1030', 'light_stand'], 'F-1-4': ['Avenger A1030', 'light_stand'],
    'G-1-1': ['Sony MDR-7506', 'headphones'], 'G-1-2': ['Sony MDR-7506', 'headphones'], 'G-1-3': ['Beyerdynamic DT 770', 'headphones'],
    'G-2-1': ['Kabel XLR 5 m', 'cable'], 'G-2-2': ['Kabel XLR 5 m', 'cable'], 'G-2-3': ['Kabel SDI 10 m', 'cable'],
    'B-1-2': ['Sachtler Ace', 'tripod'], 'B-1-3': ['Manfrotto Nano', 'light_stand'], 'B-2-1': ['Manfrotto 190', 'tripod'], 'B-2-2': ['Avenger A1030', 'light_stand'],
  }
  const furnish = async ({ store, page, settle }, ZOOM_OUT) => {
    const layout = await store(async (s, fixtures) => {
      const g = s.getState()
      g.enterBuild()
      const ids = {}
      for (const [type, x, z] of fixtures) {
        g.addDraftFixture(type)
        const f = s.getState().build.draft.at(-1)
        ids[type] = f.prefix
        s.getState().moveDraftFixture(f.id, x, z)
      }
      s.getState().moveDraftFixture('F-B', 3.75, -0.75)
      if (!await s.getState().saveBuild()) throw new Error('saveBuild failed: ' + s.getState().lastError)
      return { ids, fixtures: s.getState().data.fixtures.map((f) => [f.id, f.type, f.prefix, f.x, f.z, f.rotation]) }
    }, FIXTURES)
    console.log('layout', JSON.stringify(layout))
    const missing = await store(async (s, gear) => {
      const out = []
      for (const [slot, [name, category]] of Object.entries(gear)) {
        if (!await s.getState().createAsset({ name, category, homeSlotId: slot })) out.push(slot + ':' + s.getState().lastError)
      }
      return out
    }, GEAR)
    if (missing.length) throw new Error('createAsset failed: ' + missing.join(', '))
    await store((s) => { s.getState().select(null); s.getState().setViewQuarter(0) })
    await page.getByRole('button', { name: 'Widok domyślny' }).click()
    for (let i = 0; i < ZOOM_OUT; i++) { await page.getByRole('button', { name: 'Oddal' }).click(); await settle(300) }
    await page.addStyleTag({ content: '.scene-controls{visibility:hidden!important}' }) // camera bar is not part of the picture
    await settle(2500)
    return null
  }

  const reset = (store, user = 'u-admin') => store((s, u) => { document.querySelectorAll('[data-shot-hl]').forEach((e) => e.removeAttribute('data-shot-hl')); s.getState().exitBuild(); s.getState().resetDemo(); s.getState().setCurrentUser(u); s.getState().select(null) }, user)
  // Checkout / return are shown to members, so they are shot as the demo member Kuba (no admin-only EDYTUJ / WYCOFAJ Z UŻYTKU).

  const welcomeShot = (m) => ({
    welcome: async (api) => {
      await furnish(api, m ? 3 : 1)
      return m ? { x: 30, y: 340, width: 570, height: 428 } : { x: 125, y: 335, width: 900, height: 562 }
    },
  })

  const shots = (m) => ({
    checkout: async ({ store, page, viewport }) => {
      await reset(store, 'u-member')
      await store((s) => s.getState().select({ kind: 'asset', id: 'GR-0001' }))
      await page.waitForTimeout(800)
      const b = await hl(page, '.asset-card', 'Pobierz')
      return m ? around(b, viewport) : { x: 330, y: 150, width: 940, height: 470 }
    },
    return: async ({ store, page, viewport }) => {
      await reset(store, 'u-member')
      await store(async (s) => { await s.getState().checkoutAsset('GR-0001'); s.getState().select({ kind: 'asset', id: 'GR-0001' }) })
      await page.waitForTimeout(800)
      const b = await hl(page, '.asset-card', 'Zwróć')
      return m ? around(b, viewport) : { x: 330, y: 250, width: 940, height: 470 }
    },
    build: async ({ store, page }) => {
      await reset(store)
      await store((s) => { s.getState().enterBuild(); if (window.innerWidth > 760) s.getState().addDraftFixture('table') })
      await page.waitForTimeout(800)
      if (!m) await hl(page, '.scene-controls', 'Zapisz układ')
      else await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()) // no focus ring on „Anuluj”
      return m ? { x: 0, y: 110, width: 390, height: 300 } : { x: 0, y: 290, width: 900, height: 510 }
    },
    add: async ({ store, page }) => {
      await reset(store)
      await store((s) => s.getState().select({ kind: 'slot', id: 'A-1-1' }))
      await page.waitForTimeout(800)
      await hl(page, 'body', 'Dodaj sprzęt tutaj')
      return m ? { x: 0, y: 380, width: 390, height: 260 } : { x: 330, y: 100, width: 940, height: 470 }
    },
  })
  // Mobile: a 390x300 window centred on the highlighted button, clamped to the viewport.
  const around = (b, vp) => ({ x: 0, y: Math.round(Math.max(0, Math.min(vp.height - 300, b.y + b.height / 2 - 150))), width: vp.width, height: 300 })

  // Wider viewports than the real devices (still the same layouts): the whole room fits at a readable zoom.
  await run('desktop', { width: 1700, height: 1000 }, welcomeShot(false))
  await run('mobile', { width: 740, height: 900 }, welcomeShot(true))
  await run('desktop', { width: 1280, height: 800 }, shots(false))
  await run('mobile', { width: 390, height: 844 }, shots(true))

  let bad = false
  for (const [n, dim, b] of sizes) { console.log(`${n}  ${dim}  ${(b / 1024).toFixed(1)} kB`); if (b > MAX_BYTES) bad = true }
  await browser.close()
  cleanup()
  if (bad) { console.error('Some files exceed 60 kB.'); process.exit(1) }
} catch (e) {
  await fail(1, String(e?.stack ?? e))
}
