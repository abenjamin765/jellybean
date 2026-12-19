// Export and player parity (H06). Slower: rasterizes frames, encodes MP4, drives Chromium.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { chromium, type Browser } from 'playwright'
import { assertValid, compile } from '../src/compile'
import { eachFrame, frameDelays, frameTimes, renderAnimation, renderMP4, renderPNG, renderStandaloneSVG } from '../src/export'
import { Resvg } from '@resvg/resvg-js'
import sharp from 'sharp'
import { renderSVG } from '../src/render-svg'
import { evaluate } from '../src/timeline'
import { column, production, reveal } from '../src/author'
import { Headline, INTER } from '../src/props'
import search from '../examples/search'
import follow from '../examples/follow'

const baseDir = new URL('..', import.meta.url).pathname
const c = assertValid(compile(search, { baseDir }))
const tmp = mkdtempSync(join(tmpdir(), 'ui-motion-'))
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
const ssim = (a: string, b: string) =>
  +execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${a}" -i "${b}" -lavfi ssim -f null - 2>&1 | grep -o 'All:[0-9.]*' | cut -c5-`], { encoding: 'utf8' })

describe('export', () => {
  it('renders the same PNG for the same timestamp', () => {
    expect(sha(renderPNG(c, 4200, baseDir))).toBe(sha(renderPNG(c, 4200, baseDir)))
  })
  it('parallel export is byte-identical to serial (frames and MP4)', async () => {
    const f = assertValid(compile(follow, { baseDir }))
    const times = frameTimes(f, 4).filter((_, i) => i % 3 === 0) // spread across the whole follow production, shadows included
    const hashes = async (workers: number) => { const h: string[] = []; await eachFrame(f, times, baseDir, workers, (px, i) => { h[i] = sha(px) }); return h }
    const serial = await hashes(1)
    expect(await hashes(4)).toEqual(serial)
    expect(serial.length).toBe(times.length)
    const a = join(tmp, 'serial.mp4'), b = join(tmp, 'parallel.mp4')
    await renderMP4(c, a, baseDir, { fps: 10, workers: 1 }); await renderMP4(c, b, baseDir, { fps: 10, workers: 6 })
    expect(sha(readFileSync(b))).toBe(sha(readFileSync(a)))
  }, 120_000)
  it('frame delays track real time at the format clock', () => {
    const d = frameDelays(91, 30, 10) // GIF ticks are 10 ms; 30 fps = 33.3 ms
    expect(new Set(d)).toEqual(new Set([30, 40]))
    expect(d.reduce((a, b) => a + b, 0)).toBe(3030) // 91 frames × 33.3 ms, rounded to the tick
  })
  it('animated WebP (lossless, exact) and GIF: size, frames, timing, loop', async () => {
    const h = Headline({ id: 'h', text: 'Hello.' })
    const p = assertValid(compile(production({ size: [320, 180], fps: 30, fonts: INTER, tail: 200, script: reveal(h, { by: 'word' }), stage: column({ align: 'center', pad: 40 }, h) }), { baseDir }))
    for (const format of ['webp', 'gif'] as const) {
      const file = join(tmp, `small.${format}`)
      const r = await renderAnimation(p, file, baseDir, { format, width: 160, workers: 2 })
      const m = await sharp(file, { animated: true }).metadata()
      expect([m.format, m.width, m.pageHeight, m.loop]).toEqual([format, 160, 90, 0])
      expect(r.frames).toBe(frameTimes(p, r.fps).length)
      expect(m.pages).toBeLessThanOrEqual(r.frames) // identical consecutive frames merge into one longer frame
      expect(m.delay!.reduce((a, b) => a + b, 0)).toBe(r.durationMs)
      expect(Math.abs(r.durationMs - r.frames * (1000 / r.fps))).toBeLessThanOrEqual(10)
      // last page = final frame of the production, rasterized directly
      const last = await sharp(file, { page: m.pages! - 1 }).ensureAlpha().raw().toBuffer()
      const want = new Resvg(renderSVG(p, evaluate(p, frameTimes(p, r.fps).at(-1)!)), { font: { fontFiles: p.fonts.map((f) => join(baseDir, f.src)), loadSystemFonts: false }, fitTo: { mode: 'width', value: 160 } }).render().pixels
      let err = 0
      for (let i = 0; i < want.length; i++) if (i % 4 !== 3) err += Math.abs(last[i] - want[i])
      err /= (want.length * 3) / 4
      expect(err).toBeLessThan(format === 'webp' ? 0.01 : 3)
    }
  })
  it('standalone SVG frames need no fonts and match the PNG', () => {
    const svg = renderStandaloneSVG(c, 4200, baseDir)
    expect(svg).not.toContain('<text')
    const a = new Resvg(svg, { font: { loadSystemFonts: false } }).render().pixels
    const b = new Resvg(renderSVG(c, evaluate(c, 4200)), { font: { fontFiles: c.fonts.map((f) => join(baseDir, f.src)), loadSystemFonts: false } }).render().pixels
    let err = 0
    for (let i = 0; i < a.length; i++) err += Math.abs(a[i] - b[i])
    expect(err / a.length).toBeLessThan(0.05)
  })
  it('encodes an H.264 yuv420p MP4 with exactly the expected frames', async () => {
    const h = Headline({ id: 'h', text: 'Hello.' })
    const small = assertValid(compile(production({ size: [320, 180], fps: 30, fonts: INTER, tail: 200, script: reveal(h, { by: 'word' }), stage: column({ align: 'center', pad: 40 }, h) }), { baseDir }))
    const file = join(tmp, 'small.mp4')
    const rep = await renderMP4(small, file, baseDir)
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-count_frames', '-show_streams', file], { encoding: 'utf8' })).streams[0]
    expect([probe.codec_name, probe.pix_fmt, probe.width, probe.height, +probe.nb_read_frames]).toEqual(['h264', 'yuv420p', 320, 180, frameTimes(small).length])
    expect(rep.frames).toBe(frameTimes(small).length)
  })
})

describe('player (Chromium)', () => {
  let browser: Browser
  let bundle = ''
  beforeAll(async () => {
    const out = (await build({ logLevel: 'silent', configFile: false, build: { write: false, minify: false, lib: { entry: join(baseDir, 'src/player.ts'), formats: ['iife'], name: 'UIMotion' } } })) as { output: { code: string }[] }[]
    bundle = out[0].output[0].code
    browser = await chromium.launch()
  }, 60_000)
  afterAll(() => browser?.close())

  const open = async (attrs: string, reduced = false) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('http://player.test/**', (route) => {
      const p = new URL(route.request().url()).pathname
      if (p === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="margin:0"><ui-production src="/production.json" assets="/" ${attrs} style="width:1280px"></ui-production><script src="/player.js"></script>` })
      if (p === '/player.js') return route.fulfill({ contentType: 'text/javascript', body: bundle })
      if (p === '/production.json') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(c) })
      if (p.startsWith('/assets/fonts/')) return route.fulfill({ contentType: 'font/ttf', body: readFileSync(join(baseDir, p)) })
      return route.fulfill({ status: 404 })
    })
    await page.goto('http://player.test/')
    await page.waitForFunction(() => (document.querySelector('ui-production') as any)?.production && document.fonts.status === 'loaded' && document.fonts.size >= 4)
    await page.evaluate(() => document.fonts.ready)
    return { page, errors }
  }

  it('H06: a seeked player frame matches the exported PNG', async () => {
    const { page, errors } = await open('')
    await page.evaluate(() => (document.querySelector('ui-production') as any).seek(4200))
    const shot = join(tmp, 'player-4200.png'), exp = join(tmp, 'export-4200.png')
    writeFileSync(shot, await page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 720 } }))
    writeFileSync(exp, renderPNG(c, 4200, baseDir))
    const score = ssim(shot, exp)
    console.info(`player vs export SSIM @4200ms: ${score}`)
    expect(score).toBeGreaterThan(0.99)
    expect(errors).toEqual([])
    await page.close()
  }, 30_000)

  it('keyboard controls, play/pause and cleanup', async () => {
    const { page, errors } = await open('')
    const el = page.locator('ui-production')
    expect(await el.evaluate((e: any) => [e.paused, e.currentTime])).toEqual([true, c.poster])
    await el.focus()
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowRight')
    expect(await el.evaluate((e: any) => e.currentTime)).toBe(1000)
    await page.keyboard.press('Space')
    await page.waitForTimeout(300)
    const [paused, t] = await el.evaluate((e: any) => [e.paused, e.currentTime])
    expect(paused).toBe(false)
    expect(t).toBeGreaterThan(1100)
    expect(await page.getByRole('button', { name: 'Pause' }).count()).toBe(1)
    await el.evaluate((e: any) => e.remove())
    expect(await el.count()).toBe(0)
    expect(errors).toEqual([])
    await page.close()
  }, 30_000)

  it('reduced motion shows the poster instead of autoplaying', async () => {
    const { page } = await open('autoplay loop', true)
    expect(await page.locator('ui-production').evaluate((e: any) => [e.paused, e.currentTime])).toEqual([true, c.poster])
    await page.close()
  }, 30_000)
})
