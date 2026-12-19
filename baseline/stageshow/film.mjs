// Films the Stageshow baseline frame by frame with its virtual clock, then encodes MP4.
// Run: node baseline/stageshow/film.mjs  (starts its own vite server)
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
const here = new URL('.', import.meta.url).pathname
const out = here + '../../out/baseline-stageshow/'
rmSync(out, { recursive: true, force: true }); mkdirSync(out + 'frames', { recursive: true })
const server = await createServer({ configFile: here + 'vite.config.ts', logLevel: 'error', server: { port: 5199 } })
await server.listen()
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('console', (m) => m.type() === 'error' && console.log('page:', m.text()))
await page.goto('http://localhost:5199/?record')
// waitForFunction polls on the page's timers, which the virtual clock freezes
while (!(await page.evaluate(() => !!(window.__stageshow?.clock && document.querySelector('.ss-stage'))))) await new Promise((r) => setTimeout(r, 100))
await page.evaluate(() => document.fonts.ready)
const FRAMES = 30 * 7, t0 = performance.now()
for (let i = 0; i < FRAMES; i++) {
  await page.evaluate(() => window.__stageshow.clock.step(1))
  await page.screenshot({ path: `${out}frames/f${String(i).padStart(4, '0')}.png` })
}
const ms = performance.now() - t0
await browser.close(); await server.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', out + 'frames/f%04d.png', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', out + 'baseline.mp4'])
console.log(JSON.stringify({ frames: FRAMES, msPerFrame: +(ms / FRAMES).toFixed(1), mp4: out + 'baseline.mp4' }))
