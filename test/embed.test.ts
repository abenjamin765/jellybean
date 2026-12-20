// The web player embedded in a page: scroll-driven playback and live parameters (in Chromium).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser, type Page } from 'playwright'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assertValid, compile } from '../src/compile'
import { compilerBundle, playerBundle, publish } from '../src/publish'
import loop from '../examples/embed/loop'
import live from '../examples/embed/live'

const baseDir = new URL('..', import.meta.url).pathname
const c = assertValid(compile(loop, { baseDir }))
let browser: Browser, js: string, compiler: string
const liveC = assertValid(compile(live, { baseDir }))
const types: Record<string, string> = { '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf' }

/** A page at http://site.test/ with `body` around the player; the player, production and fonts are served. */
async function open(body: string, o: { reducedMotion?: 'reduce'; production?: typeof c; source?: object } = {}): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
  page.on('pageerror', (e) => console.log('pageerror', e.message)); page.on('console', (m) => m.type() !== 'log' && console.log('console', m.text()))
  if (o.reducedMotion) await page.emulateMedia({ reducedMotion: o.reducedMotion })
  await page.route('http://site.test/**', (r) => {
    const p = new URL(r.request().url()).pathname
    if (p === '/') return r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="margin:0">${body}<script src="/player.js"></script></body>` })
    if (p === '/player.js') return r.fulfill({ contentType: types['.js'], body: js })
    if (p === '/production.json') return r.fulfill({ contentType: types['.json'], body: JSON.stringify(o.production ?? c) })
    if (p === '/source.json') return r.fulfill({ contentType: types['.json'], body: JSON.stringify(o.source) })
    if (p === '/compiler.js') return r.fulfill({ contentType: types['.js'], body: compiler })
    return r.fulfill({ contentType: types[p.slice(p.lastIndexOf('.'))] ?? 'application/octet-stream', body: readFileSync(baseDir + p.slice(1)) })
  })
  await page.goto('http://site.test/')
  await page.waitForFunction(() => (document.querySelector('ui-production') as any)?.production)
  return page
}
const time = (page: Page) => page.evaluate(() => (document.querySelector('ui-production') as any).currentTime as number)
const scrollPage = async (page: Page, y: number) => { await page.evaluate((y) => window.scrollTo(0, y), y); await page.evaluate(() => new Promise(requestAnimationFrame)); await page.evaluate(() => new Promise(requestAnimationFrame)) }

beforeAll(async () => { [js, compiler] = await Promise.all([playerBundle(), compilerBundle()]); browser = await chromium.launch() }, 120_000)
afterAll(() => browser?.close())

describe('scroll-driven playback', () => {
  const tall = (attr: string) => `<div style="height:1400px"></div><ui-production id="p" src="/production.json" assets="/" ${attr} style="display:block;width:600px"></ui-production><div style="height:1400px"></div>`
  it('time follows the element through the viewport, the same position always shows the same frame', async () => {
    const page = await open(tall('scroll'))
    const h = await page.evaluate(() => document.querySelector('ui-production')!.getBoundingClientRect().height)
    await scrollPage(page, 0); expect(await time(page)).toBe(0) // not yet in view
    const mid = 1400 + h / 2 - 350 // the element's centre at the viewport's centre: half way
    await scrollPage(page, mid); const t = await time(page)
    expect(t).toBeCloseTo(c.duration / 2, -1)
    await scrollPage(page, mid + 200); expect(await time(page)).toBeGreaterThan(t)
    await scrollPage(page, mid); expect(await time(page)).toBe(t) // backwards: the same frame again
    await scrollPage(page, 4000); expect(await time(page)).toBe(c.duration)
    expect(await page.evaluate(() => document.querySelector('ui-production')!.shadowRoot!.querySelector('.bar')!.hasAttribute('hidden'))).toBe(true)
  }, 30_000)
  it('a { start, end } range in document pixels', async () => {
    const page = await open(tall(''))
    await page.evaluate(() => { (document.querySelector('ui-production') as any).scrollRange = { start: 100, end: 1100 } })
    await scrollPage(page, 600)
    expect(await time(page)).toBeCloseTo(c.duration / 2, 0)
    await page.evaluate(() => { (document.querySelector('ui-production') as any).scrollRange = null })
    expect(await page.evaluate(() => document.querySelector('ui-production')!.shadowRoot!.querySelector('.bar')!.hasAttribute('hidden'))).toBe(false)
  }, 30_000)
  it('reduced motion: scrolling leaves the poster frame in place', async () => {
    const page = await open(tall('scroll'), { reducedMotion: 'reduce' })
    for (const y of [0, 1500, 3000]) { await scrollPage(page, y); expect(await time(page)).toBe(c.poster) }
  }, 30_000)
})

describe('live parameters', () => {
  const embed = (attrs = '') => `<ui-production src="/production.json" assets="/" ${attrs} style="display:block;width:960px"></ui-production>`
  /** the headline's words, as compiled (a word-by-word reveal splits the text node into words) */
  const titleText = (page: Page) => page.evaluate(() => { const out: string[] = []; const walk = (n: any) => { if (n.type === 'text' && /^title\.w\d+$/.test(n.id)) out.push(n.text); n.children?.forEach(walk) }; walk((document.querySelector('ui-production') as any).production.scene); return out.join(' ') })
  it('set() re-binds parameters and recompiles in the browser, keeping the current time', async () => {
    const page = await open(embed(), { production: liveC, source: live })
    await page.evaluate(() => { const p = document.querySelector('ui-production') as any; p.pause(); p.seek(2000) })
    const [ms, total] = await page.evaluate(async () => { const t0 = performance.now(); const ms = await (document.querySelector('ui-production') as any).set({ productName: 'Orbit Pro Max', accent: '#e5484d' }); return [ms, performance.now() - t0] })
    expect(await titleText(page)).toBe('Meet Orbit Pro Max.')
    expect(await time(page)).toBe(2000)
    const svg = await page.evaluate(() => document.querySelector('ui-production')!.shadowRoot!.querySelector('.view')!.innerHTML)
    expect(svg).toContain('>Max.<')
    // a second change, warm: this is what dragging a colour picker or typing a name costs
    const warm = await page.evaluate(() => (document.querySelector('ui-production') as any).set({ productName: 'Orbit' }))
    console.log(`live set(): first ${total.toFixed(0)} ms with loading compiler.js and fonts (compile ${ms.toFixed(0)} ms), then ${warm.toFixed(0)} ms per change`)
    expect(warm).toBeLessThan(250)
  }, 60_000)
  it('data-param-* attributes bind on load and when they change', async () => {
    const page = await open(embed('data-param-product-name="Lumen"'), { production: liveC, source: live })
    await page.waitForFunction(() => JSON.stringify((document.querySelector('ui-production') as any).production.scene).includes('"Lumen."'))
    await page.evaluate(() => document.querySelector('ui-production')!.setAttribute('data-param-product-name', 'Lumen Studio'))
    await page.waitForFunction(() => JSON.stringify((document.querySelector('ui-production') as any).production.scene).includes('"Studio."'))
  }, 60_000)
})

describe('--publish with the source', () => {
  it('ships the compiler and source, a form for the parameters and a scroll-driven copy', async () => {
    const out = mkdtempSync(join(tmpdir(), 'embed-pub-'))
    await publish(liveC, out, baseDir, { title: 'Meet Orbit', description: 'demo', source: live })
    for (const f of ['index.html', 'player.js', 'compiler.js', 'source.json']) expect(existsSync(join(out, f)), f).toBe(true)
    const html = readFileSync(join(out, 'index.html'), 'utf8')
    expect(html).toContain('data-param="productName"')
    expect(html).toContain('type="color"')
    expect(html).toContain('scroll="#track"')
  }, 120_000)
})
