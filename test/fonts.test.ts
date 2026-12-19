// Custom fonts: a production declares its own families (weights, italic) from files; layout, the browser
// player and offline export must all use the same faces. resvg matches on the name inside the font file, so
// export renames runs to it. Fixture: macOS Georgia under a different declared name (skipped elsewhere;
// nothing is copied into the repo).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { chromium, type Browser } from 'playwright'
import { Resvg } from '@resvg/resvg-js'
import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderSVG } from '../src/render-svg'
import { exportSVG, renderPNG } from '../src/export'
import { index } from '../src/layout'
import { column, production, text, wait } from '../src/author'
import { INTER } from '../src/props'
import type { Font } from '../src/model'

const SYS = '/System/Library/Fonts/Supplemental'
const files = { 'Georgia.ttf': [400, 'normal'], 'Georgia Italic.ttf': [400, 'italic'], 'Georgia Bold.ttf': [700, 'normal'] } as const
const have = Object.keys(files).every((f) => existsSync(join(SYS, f)))
const repo = new URL('..', import.meta.url).pathname
const dir = mkdtempSync(join(tmpdir(), 'fonts-'))
const ssim = (a: string, b: string) => +execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${a}" -i "${b}" -lavfi ssim -f null - 2>&1 | grep -o 'All:[0-9.]*' | cut -c5-`], { encoding: 'utf8' })

describe.skipIf(!have)('custom fonts', () => {
  let c: ReturnType<typeof compile>, browser: Browser, bundle = ''
  const BRAND: Font[] = Object.entries(files).map(([f, [weight, style]]) => ({ family: 'Brand Serif', weight, style, src: `assets/brand/${f}` }))
  beforeAll(async () => {
    mkdirSync(join(dir, 'assets/brand'), { recursive: true }); mkdirSync(join(dir, 'assets/fonts'), { recursive: true })
    for (const f of Object.keys(files)) copyFileSync(join(SYS, f), join(dir, 'assets/brand', f))
    for (const f of INTER) copyFileSync(join(repo, f.src), join(dir, f.src))
    c = assertValid(compile(production({ size: [640, 240], fonts: [...INTER, ...BRAND], background: '#ffffff', script: wait(1),
      stage: column({ pad: 24, gap: 6 },
        text({ id: 'reg', text: 'Senior Product Designer', font: { size: 30, family: 'Brand Serif' }, fill: '#111111' }),
        text({ id: 'ital', text: 'Interview on Thursday', font: { size: 30, family: 'Brand Serif', style: 'italic' }, fill: '#111111' }),
        text({ id: 'bold', text: 'Northwind Recruiting', font: { size: 30, family: 'Brand Serif', weight: 700 }, fill: '#111111' }),
        text({ id: 'inter', text: 'Inter beside it', font: { size: 30, weight: 600 }, fill: '#111111' })) }), { baseDir: dir }))
    const out = (await build({ logLevel: 'silent', configFile: false, build: { write: false, minify: false, lib: { entry: join(repo, 'src/player.ts'), formats: ['iife'], name: 'UIMotion' } } })) as { output: { code: string }[] }[]
    bundle = out[0].output[0].code
    browser = await chromium.launch()
  }, 60_000)
  afterAll(() => browser?.close())

  it('compiles cleanly; layout measures each declared face (italic and bold differ from regular)', () => {
    expect(c.diagnostics).toEqual([])
    const w = (id: string) => [...index(c.scene).values()].find((n) => n.id.endsWith(id))!.box.w
    const regular = compile(production({ size: [640, 240], fonts: [...INTER, ...BRAND], script: wait(1), stage: column({}, text({ id: 'x', text: 'Interview on Thursday', font: { size: 30, family: 'Brand Serif' } })) }), { baseDir: dir })
    expect(w('ital')).not.toBeCloseTo([...index(regular.scene).values()].find((n) => n.id.endsWith('x'))!.box.w, 0)
    expect(w('bold')).toBeGreaterThan(0)
  })

  it('export renders the declared faces: matches the browser player, and the unmapped SVG would not', async () => {
    const page = await browser.newPage({ viewport: { width: 640, height: 320 }, deviceScaleFactor: 1 })
    await page.route('http://f.test/**', (r) => {
      const p = decodeURIComponent(new URL(r.request().url()).pathname)
      if (p === '/') return r.fulfill({ contentType: 'text/html', body: `<body style="margin:0"><ui-production assets="/" style="width:640px"></ui-production><script src="/p.js"></script>` })
      if (p === '/p.js') return r.fulfill({ contentType: 'text/javascript', body: bundle })
      return existsSync(join(dir, p)) ? r.fulfill({ contentType: 'font/ttf', body: readFileSync(join(dir, p)) }) : r.fulfill({ status: 404 })
    })
    await page.goto('http://f.test/')
    await page.evaluate((c) => { const el = document.querySelector('ui-production') as any; el.production = c; el.pause(); el.seek(1) }, c as unknown)
    await page.waitForFunction(() => document.fonts.size >= 7 && [...document.fonts].every((f) => f.status === 'loaded'))
    await page.evaluate((c) => { const el = document.querySelector('ui-production') as any; el.production = c; el.pause(); el.seek(1) }, c as unknown) // redraw with fonts in
    const shot = join(dir, 'player.png'), png = join(dir, 'export.png'), raw = join(dir, 'unmapped.png')
    writeFileSync(shot, await page.screenshot({ clip: { x: 0, y: 0, width: 640, height: 240 } }))
    writeFileSync(png, renderPNG(c, 1, dir))
    const opts = { font: { fontFiles: c.fonts.map((f) => join(dir, f.src)), loadSystemFonts: false, defaultFontFamily: 'Inter' } }
    writeFileSync(raw, new Resvg(renderSVG(c, evaluate(c, 1)), opts).render().asPng())
    const good = ssim(shot, png), bad = ssim(shot, raw)
    console.info(`custom font SSIM vs player: mapped ${good}, unmapped ${bad}`)
    expect(exportSVG(c, 1, dir)).toContain('font-family="Georgia"')
    expect(good).toBeGreaterThan(0.98)
    expect(bad).toBeLessThan(good - 0.01) // without the mapping resvg falls back to another face
    await page.close()
  }, 60_000)
})

describe('font weight through states', () => {
  it('a state switches weight mid-transition and the text reflows to the bolder width', async () => {
    const { state } = await import('../src/author')
    const src = production({ size: [400, 100], fonts: INTER, tail: 100, script: state('tab', 'on', { duration: 200 }),
      stage: column({ pad: 20 }, text({ id: 'tab', text: 'Messaging', font: { size: 20, weight: 400 }, states: { on: { '': { font: { weight: 700 } } } } })) })
    const c = assertValid(compile(src, { baseDir: repo }))
    expect(c.diagnostics).toEqual([])
    const fw = (t: number) => renderSVG(c, evaluate(c, t)).match(/font-weight="(\d+)"/)![1]
    expect([fw(0), fw(99), fw(101), fw(c.duration)]).toEqual(['400', '400', '700', '700'])
    expect(evaluate(c, c.duration).values['tab:bw']).toBeGreaterThan(evaluate(c, 0).values['tab:bw'] as number ?? 0)
  })
})
