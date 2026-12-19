// Phase 6: rehearsal inspector + contact sheet.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { chromium, type Browser } from 'playwright'
import sharp from 'sharp'
import { assertValid, compile } from '../src/compile'
import { renderContactSheet } from '../src/export'
import { lanes, nodesAt, worldView } from '../src/rehearse'
import { evaluate } from '../src/timeline'
import follow from '../examples/follow'

const baseDir = new URL('..', import.meta.url).pathname
const c = assertValid(compile(follow, { baseDir }))
const tmp = mkdtempSync(join(tmpdir(), 'rehearse-'))

describe('inspector model', () => {
  it('packs overlapping cues into separate lanes, never overlapping within a lane', () => {
    const laid = lanes(c.cues)
    for (const a of laid) for (const b of laid) if (a !== b && a.lane === b.lane) expect(a.t1 <= b.t0 || b.t1 <= a.t0).toBe(true)
    expect(Math.max(...laid.map((q) => q.lane))).toBeGreaterThan(0) // follow.ts has a parallel camera + morph
  })
  it('lists named nodes with live boxes; word splits and anonymous wrappers are hidden', () => {
    const { nodes } = nodesAt(c, 5600)
    expect(nodes.some((n) => n.id.endsWith('r4821'))).toBe(true)
    expect(nodes.some((n) => /\.w\d+$/.test(n.id) || /(^|\.)_\d+/.test(n.id))).toBe(false)
  })
  it('world view = the same production without camera tracks', () => {
    const w = worldView(c)
    expect(Object.keys(w.tracks).some((k) => k.startsWith('camera:'))).toBe(false)
    expect(evaluate(w, 9200).values['camera:zoom'] ?? 1).toBe(1)
  })
})

describe('contact sheet', () => {
  it('one cell per distinct cue end, laid out in a grid', async () => {
    const r = await renderContactSheet(c, join(tmp, 'sheet.png'), baseDir, { cellWidth: 200 })
    expect(r.cells).toBe(new Set(c.cues.map((q) => q.t1)).size)
    const m = await sharp(r.file).metadata()
    expect(m.width).toBe(4 * (200 + 12) + 12)
    const n = await renderContactSheet(c, join(tmp, 'six.png'), baseDir, { at: 6, cols: 3, cellWidth: 120 })
    expect([n.cells, n.times[0], n.times.at(-1)]).toEqual([6, 0, c.duration])
    expect(r.times).toEqual([...r.times].sort((a, b) => a - b)) // cells in time order
  }, 60_000)
})

describe('inspector (Chromium)', () => {
  let browser: Browser, bundle = ''
  beforeAll(async () => {
    const out = (await build({ logLevel: 'silent', configFile: false, build: { write: false, minify: false, lib: { entry: join(baseDir, 'src/inspector.ts'), formats: ['iife'], name: 'Inspector' } } })) as { output: { code: string }[] }[]
    bundle = out[0].output[0].code
    browser = await chromium.launch()
  }, 60_000)
  afterAll(() => browser?.close())

  it('cue markers seek, overlays toggle, the camera frame shows in world view, nodes select, no errors', async () => {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const html = readFileSync(join(baseDir, 'inspector.html'), 'utf8').replace('<script type="module" src="/src/inspector.ts"></script>', '<script src="/inspector.js"></script>')
    await page.route('http://insp.test/**', (r) => {
      const p = new URL(r.request().url()).pathname
      if (p === '/inspector.html') return r.fulfill({ contentType: 'text/html', body: html })
      if (p === '/inspector.js') return r.fulfill({ contentType: 'text/javascript', body: bundle })
      if (p === '/p.json') return r.fulfill({ contentType: 'application/json', body: JSON.stringify(c) })
      if (p.startsWith('/assets/')) return r.fulfill({ contentType: 'font/ttf', body: readFileSync(join(baseDir, p)) })
      return r.fulfill({ status: 404 })
    })
    await page.goto('http://insp.test/inspector.html?src=/p.json')
    await page.waitForFunction(() => document.querySelectorAll('#timeline .cue').length > 0)
    expect(await page.locator('#timeline .cue').count()).toBe(c.cues.length)
    const cue = c.cues.find((q) => q.action === 'morph')!
    await page.locator(`.cue[data-cue="${cue.id}"]`).click()
    expect(await page.evaluate(() => (document.querySelector('ui-production') as any).currentTime)).toBe(cue.t0)
    await page.waitForFunction(() => document.querySelector('#active')!.textContent!.includes('morph'))
    expect(await page.locator('#overlay rect.bound').count()).toBeGreaterThan(10)
    await page.uncheck('#o-bounds')
    expect(await page.locator('#overlay rect.bound').count()).toBe(0)
    await page.check('#o-anchors')
    expect(await page.locator('#overlay circle.anchor').count()).toBeGreaterThan(5)
    await page.check('#o-camera')
    expect(await page.locator('#overlay rect.frame').count()).toBe(1)
    // select the phone notification by clicking its box on the stage
    await page.check('#o-bounds')
    const target = (await page.evaluate(() => { const r = document.querySelector('#overlay')!.getBoundingClientRect(); return [r.left, r.top, r.width] })) as number[]
    const { nodes } = nodesAt(worldView(c), cue.t0)
    const n = nodes.find((x) => x.id.endsWith('n-older'))!
    const s = target[2] / c.size[0]
    await page.mouse.click(target[0] + (n.box.x + n.box.w / 2) * s, target[1] + (n.box.y + n.box.h / 2) * s)
    expect(await page.textContent('#node')).toContain('n-older')
    expect(await page.textContent('#diagnostics')).toContain('No warnings')
    expect(errors).toEqual([])
    await page.close()
  }, 60_000)
})
