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
const vite = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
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
  const reset = (store) => store((s) => { document.querySelectorAll('[data-shot-hl]').forEach((e) => e.removeAttribute('data-shot-hl')); s.getState().exitBuild(); s.getState().resetDemo(); s.getState().setCurrentUser('u-admin'); s.getState().select(null) })

  const shots = (m) => ({
    welcome: async ({ store }) => {
      await reset(store)
      return m ? { x: 0, y: 300, width: 390, height: 340 } : { x: 60, y: 200, width: 800, height: 400 }
    },
    checkout: async ({ store, page, viewport }) => {
      await reset(store)
      await store((s) => s.getState().select({ kind: 'asset', id: 'GR-0001' }))
      await page.waitForTimeout(800)
      const b = await hl(page, '.asset-card', 'Pobierz')
      return m ? around(b, viewport) : { x: 330, y: 150, width: 940, height: 470 }
    },
    return: async ({ store, page, viewport }) => {
      await reset(store)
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
