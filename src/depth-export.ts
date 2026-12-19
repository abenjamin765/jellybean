// Offline export for the WebGL depth renderer: headless Chromium with a pinned software rasterizer (SwiftShader
// through ANGLE) runs the same page code as the browser viewer; frames come back as PNG and go to ffmpeg.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { chromium, type Browser, type Page } from 'playwright'
import { frameTimes } from './export'
import type { Compiled } from './model'

let bundle: Promise<string> | undefined
const pageBundle = () => (bundle ??= (async () => {
  const { build } = await import('vite')
  const out = (await build({ logLevel: 'silent', configFile: false, build: { write: false, minify: true, lib: { entry: new URL('./depth-page.ts', import.meta.url).pathname, formats: ['iife'], name: 'DepthPage' } } })) as { output: { code: string }[] }[]
  return out[0].output[0].code
})())
const wasmFile = () => join(createRequire(import.meta.url).resolve('@resvg/resvg-wasm'), '../index_bg.wasm')

export const SOFTWARE_GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']

export interface DepthSession { page: Page; readMs: number[]; rgba(t: number): Promise<Buffer>; png(t: number): Promise<Buffer>; times: number[]; frameMs: number[]; close(): Promise<void>; renderer: string }

/** A headless depth renderer for one production. `gpu: 'hardware'` uses the machine's GPU (not deterministic across machines). */
export async function openDepth(c: Compiled, baseDir: string, o: { gpu?: 'software' | 'hardware'; browser?: Browser; supersample?: number } = {}): Promise<DepthSession> {
  const browser = o.browser ?? await chromium.launch({ args: o.gpu === 'hardware' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : SOFTWARE_GL })
  const page: Page = await browser.newPage({ viewport: { width: c.size[0], height: c.size[1] }, deviceScaleFactor: 1 })
  const js = await pageBundle()
  await page.route('http://depth.test/**', (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname)
    if (p === '/') return r.fulfill({ contentType: 'text/html', body: `<body style="margin:0"><canvas id="c" width="${c.size[0]}" height="${c.size[1]}"></canvas><script>${js}</script>` })
    if (p === '/resvg.wasm') return r.fulfill({ contentType: 'application/wasm', body: readFileSync(wasmFile()) })
    const f = resolve(baseDir, p.slice(1))
    return f.startsWith(resolve(baseDir)) && existsSync(f) ? r.fulfill({ body: readFileSync(f) }) : r.fulfill({ status: 404 })
  })
  await page.goto('http://depth.test/')
  await page.evaluate(async (a: any) => { (window as any).player = await (window as any).createDepthPlayer(document.getElementById('c'), a.c, { wasm: '/resvg.wasm', assets: '/', supersample: a.ss }) }, { c: c as unknown, ss: o.supersample })
  const renderer = await page.evaluate(() => { const g = (document.getElementById('c') as HTMLCanvasElement).getContext('webgl2')!; const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER) })
  const frameMs: number[] = [], readMs: number[] = []
  const rgba = async (t: number) => { // top-down RGBA
    const { b64, ms, rd } = await page.evaluate((t) => {
      const r = (window as any).player.frame(t), gl = (window as any).player.gl.renderer.getContext() as WebGL2RenderingContext
      const t0 = performance.now(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), out = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
      const rd = performance.now() - t0
      for (let y = 0; y < h; y++) out.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4)
      let s = ''; for (let i = 0; i < out.length; i += 0x8000) s += String.fromCharCode(...out.subarray(i, i + 0x8000))
      return { b64: btoa(s), ms: r.ms, rd }
    }, t)
    frameMs.push(ms); readMs.push(rd)
    return Buffer.from(b64, 'base64')
  }
  return {
    page, renderer, frameMs, readMs, times: frameTimes(c), rgba,
    png: async (t) => sharp(await rgba(t), { raw: { width: c.size[0], height: c.size[1], channels: 4 } }).png().toBuffer(),
    async close() { await page.close(); if (!o.browser) await browser.close() },
  }
}

export async function renderDepthMP4(c: Compiled, file: string, baseDir: string, o: { fps?: number; crf?: number; workers?: number } = {}) {
  const fps = o.fps ?? c.fps, times = frameTimes(c, fps), n = o.workers ?? 4
  const browser = await chromium.launch({ args: SOFTWARE_GL })
  const ss = await Promise.all(Array.from({ length: n }, () => openDepth(c, baseDir, { browser })))
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${c.size[0]}x${c.size[1]}`, '-r', String(fps), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(o.crf ?? 16), '-preset', 'medium', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] })
  const done = new Promise<void>((ok, fail) => ff.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}`)))))
  const t0 = performance.now()
  // page k renders frames k, k+n, ...; frames are written in order, at most n in flight
  for (let i = 0; i < times.length; i += n) {
    const batch = await Promise.all(ss.map((s, k) => (i + k < times.length ? s.rgba(times[i + k]) : undefined)))
    for (const px of batch) if (px && !ff.stdin.write(px)) await new Promise((r) => ff.stdin.once('drain', r))
  }
  ff.stdin.end(); await done
  const totalMs = performance.now() - t0, all = ss.flatMap((s) => s.frameMs)
  const renderer = ss[0].renderer
  for (const s of ss) await s.close()
  await browser.close()
  return { file, frames: times.length, fps, workers: n, msPerFrame: +(totalMs / times.length).toFixed(1), drawMsPerFrame: +(all.reduce((a, b) => a + b, 0) / all.length).toFixed(1), renderer }
}
