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
import { eachFrame, frameTimes, renderMP4, renderPNG } from '../src/export'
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
