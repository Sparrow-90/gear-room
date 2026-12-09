// Renders the dev-only ?thumb= page and saves transparent PNGs:
//   fixtures: ?thumb=<type>          → public/fixtures/<type>.png (144 px)
//   gear:     ?thumb=gear:<category> → public/gear/<category>.png (192 px)
// `npm run thumbs` renders both; `npm run thumbs -- gear` (or `fixtures`) only one set.
// Needs the dev server (npm run dev) on BASE_URL (default http://localhost:5173).
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const SETS = {
  fixtures: { dir: '../public/fixtures/', param: (n) => n, names: ['shelf', 'cabinet', 'table', 'case', 'hanger', 'pegboard', 'stand_box'] },
  gear: {
    dir: '../public/gear/',
    param: (n) => `gear:${n}`,
    names: ['camera', 'lens', 'microphone', 'wireless', 'headphones', 'light', 'light_stand', 'tripod', 'battery', 'recorder', 'cable', 'accessory'],
  },
}
const only = process.argv[2]
if (only && !(only in SETS)) {
  console.error(`Unknown set "${only}" (fixtures | gear)`)
  process.exit(1)
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 400, height: 400 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
for (const [set, { dir, param, names }] of Object.entries(SETS)) {
  if (only && only !== set) continue
  const out = new URL(dir, import.meta.url)
  await mkdir(out, { recursive: true })
  for (const name of names) {
    await page.goto(`${BASE}/?thumb=${param(name)}`)
    const el = page.locator('[data-png^="data:image/png"]')
    await el.waitFor({ timeout: 20000 })
    const png = (await el.getAttribute('data-png')).split(',')[1]
    await writeFile(new URL(`${name}.png`, out), Buffer.from(png, 'base64'))
    console.log(`${set}/${name}.png`)
  }
}
await browser.close()
if (errors.length) {
  console.error(errors)
  process.exit(1)
}
