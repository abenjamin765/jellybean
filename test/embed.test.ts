// The web player embedded in a page: scroll-driven playback and live parameters (in Chromium).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser, type Page } from 'playwright'
import { readFileSync } from 'node:fs'
import { assertValid, compile } from '../src/compile'
import { playerBundle } from '../src/publish'
import loop from '../examples/embed/loop'

const baseDir = new URL('..', import.meta.url).pathname
const c = assertValid(compile(loop, { baseDir }))
let browser: Browser, js: string
const types: Record<string, string> = { '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf' }

/** A page at http://site.test/ with `body` around the player; the player, production and fonts are served. */
async function open(body: string, o: { reducedMotion?: 'reduce' } = {}): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
  if (o.reducedMotion) await page.emulateMedia({ reducedMotion: o.reducedMotion })
  await page.route('http://site.test/**', (r) => {
    const p = new URL(r.request().url()).pathname
    if (p === '/') return r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="margin:0">${body}<script src="/player.js"></script></body>` })
    if (p === '/player.js') return r.fulfill({ contentType: types['.js'], body: js })
    if (p === '/production.json') return r.fulfill({ contentType: types['.json'], body: JSON.stringify(c) })
    return r.fulfill({ contentType: types[p.slice(p.lastIndexOf('.'))] ?? 'application/octet-stream', body: readFileSync(baseDir + p.slice(1)) })
  })
  await page.goto('http://site.test/')
  await page.waitForFunction(() => (document.querySelector('ui-production') as any)?.production)
  return page
}
const time = (page: Page) => page.evaluate(() => (document.querySelector('ui-production') as any).currentTime as number)
const scrollTo = async (page: Page, y: number) => { await page.evaluate((y) => scrollTo(0, y), y); await page.evaluate(() => new Promise(requestAnimationFrame)); await page.evaluate(() => new Promise(requestAnimationFrame)) }

beforeAll(async () => { js = await playerBundle(); browser = await chromium.launch() }, 60_000)
afterAll(() => browser?.close())

describe('scroll-driven playback', () => {
  const tall = (attr: string) => `<div style="height:1400px"></div><ui-production id="p" src="/production.json" assets="/" ${attr} style="display:block;width:600px"></ui-production><div style="height:1400px"></div>`
  it('time follows the element through the viewport, the same position always shows the same frame', async () => {
    const page = await open(tall('scroll'))
    const h = await page.evaluate(() => document.querySelector('ui-production')!.getBoundingClientRect().height)
    await scrollTo(page, 0); expect(await time(page)).toBe(0) // not yet in view
    const mid = 1400 + h / 2 - 350 // the element's centre at the viewport's centre: half way
    await scrollTo(page, mid); const t = await time(page)
    expect(t).toBeCloseTo(c.duration / 2, -1)
    await scrollTo(page, mid + 200); expect(await time(page)).toBeGreaterThan(t)
    await scrollTo(page, mid); expect(await time(page)).toBe(t) // backwards: the same frame again
    await scrollTo(page, 4000); expect(await time(page)).toBe(c.duration)
    expect(await page.evaluate(() => document.querySelector('ui-production')!.shadowRoot!.querySelector('.bar')!.hasAttribute('hidden'))).toBe(true)
  }, 30_000)
  it('a { start, end } range in document pixels', async () => {
    const page = await open(tall(''))
    await page.evaluate(() => { (document.querySelector('ui-production') as any).scrollRange = { start: 100, end: 1100 } })
    await scrollTo(page, 600)
    expect(await time(page)).toBeCloseTo(c.duration / 2, 0)
    await page.evaluate(() => { (document.querySelector('ui-production') as any).scrollRange = null })
    expect(await page.evaluate(() => document.querySelector('ui-production')!.shadowRoot!.querySelector('.bar')!.hasAttribute('hidden'))).toBe(false)
  }, 30_000)
  it('reduced motion: scrolling leaves the poster frame in place', async () => {
    const page = await open(tall('scroll'), { reducedMotion: 'reduce' })
    for (const y of [0, 1500, 3000]) { await scrollTo(page, y); expect(await time(page)).toBe(c.poster) }
  }, 30_000)
})
