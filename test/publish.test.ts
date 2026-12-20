// Hero 06: one source → published embed page + MP4 + WebP + GIF + PNG, all showing the same frame at the same time.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { chromium, type Browser } from 'playwright'
import sharp from 'sharp'
import { assertValid, compile } from '../src/compile'
import { renderAnimation, renderMP4, renderPNG } from '../src/export'
import { publish } from '../src/publish'
import impossible from '../examples/impossible'

const baseDir = new URL('..', import.meta.url).pathname
const out = mkdtempSync(join(tmpdir(), 'hero06-'))
const c = assertValid(compile(impossible, { baseDir }))
const T = 6200 // mid-flight: the plan card is crossing the window edge; a whole frame at 25 and 30 fps
const ssim = (a: string, b: string) => +execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${a}" -i "${b}" -lavfi ssim -f null - 2>&1 | grep -o 'All:[0-9.]*' | cut -c5-`], { encoding: 'utf8' })
/** The page shown at time t in an animated file (encoders merge identical frames, so walk the delays). */
const pageAt = async (file: string, t: number) => {
  const { delay } = await sharp(file, { animated: true }).metadata()
  let start = 0, page = 0
  while (page < delay!.length - 1 && start + delay![page] <= t) start += delay![page++]
  return page
}

describe('hero 06: one source, published everywhere', () => {
  let browser: Browser
  beforeAll(async () => {
    writeFileSync(join(out, 'production.json'), JSON.stringify(c))
    writeFileSync(join(out, 'poster.png'), renderPNG(c, c.poster, baseDir))
    await renderMP4(c, join(out, 'video.mp4'), baseDir, { fps: 30 })
    for (const format of ['webp', 'gif'] as const) await renderAnimation(c, join(out, `video.${format}`), baseDir, { format, fps: 25, width: 640 })
    await publish(c, out, baseDir, { title: 'The impossible interface', description: 'demo' })
    browser = await chromium.launch()
  }, 180_000)
  afterAll(() => browser?.close())

  it('the published folder is self-contained and links every format', () => {
    const html = readFileSync(join(out, 'index.html'), 'utf8')
    for (const f of ['video.mp4', 'video.webp', 'video.gif', 'poster.png', 'player.js', 'production.json']) {
      expect(existsSync(join(out, f)), f).toBe(true)
      expect(html, f).toContain(f.startsWith('video') || f === 'poster.png' ? `href="${f}"` : f)
    }
    for (const f of c.fonts) expect(existsSync(join(out, f.src))).toBe(true)
    // the page also shows a scroll-driven copy of the film
    expect(html).toContain('scroll="#track"')
  })

  it('the embedded player, seeked to T, matches the PNG, MP4, WebP and GIF frames at T', async () => {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' }
    await page.route('http://site.test/**', (r) => {
      const p = new URL(r.request().url()).pathname, f = join(out, p === '/' ? 'index.html' : p)
      return existsSync(f) ? r.fulfill({ contentType: types[extname(f)] ?? 'application/octet-stream', body: readFileSync(f) }) : r.fulfill({ status: 404 })
    })
    await page.goto('http://site.test/')
    await page.waitForFunction(() => (document.querySelector('ui-production') as any)?.production && document.fonts.status === 'loaded' && document.fonts.size >= 4)
    await page.evaluate((t) => { const p = document.querySelector('ui-production') as any; p.pause(); p.seek(t) }, T)
    const el = page.locator('ui-production').first()
    const box = (await el.boundingBox())!
    const shot = join(out, 'player.png')
    writeFileSync(shot, await page.screenshot({ clip: { x: box.x, y: box.y, width: 1280, height: 720 } }))
    expect(errors).toEqual([])

    const png = join(out, 'png.png'), small = join(out, 'png-640.png'), mp4 = join(out, 'mp4.png'), webp = join(out, 'webp.png'), gif = join(out, 'gif.png')
    writeFileSync(png, renderPNG(c, T, baseDir))
    writeFileSync(small, renderPNG(c, T, baseDir, 640))
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(out, 'video.mp4'), '-vf', `select=eq(n\\,${(T * 30) / 1000})`, '-frames:v', '1', mp4])
    for (const [f, to] of [['video.webp', webp], ['video.gif', gif]]) await sharp(join(out, f), { page: await pageAt(join(out, f), T) }).png().toFile(to)

    const scores = { player: ssim(shot, png), mp4: ssim(mp4, png), webp: ssim(webp, small), gif: ssim(gif, small) }
    console.info('hero 06 SSIM vs the PNG at T:', scores)
    expect(scores.player).toBeGreaterThan(0.99)
    expect(scores.mp4).toBeGreaterThan(0.98)
    expect(scores.webp).toBeGreaterThan(0.999)
    expect(scores.gif).toBeGreaterThan(0.97)
    // and a different moment really is different (the comparison can fail)
    writeFileSync(join(out, 'other.png'), renderPNG(c, T + 400, baseDir))
    expect(ssim(shot, join(out, 'other.png'))).toBeLessThan(scores.player - 0.005)
    await page.close()
  }, 120_000)
})
