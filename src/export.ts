// Offline export: evaluate → renderSVG → resvg (no browser) → PNG or raw RGBA piped to FFmpeg.
import { Resvg } from '@resvg/resvg-js'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { Worker } from 'node:worker_threads'
import { createRequire } from 'node:module'
import { availableParallelism } from 'node:os'
import { evaluate } from './timeline'
import { renderSVG } from './render-svg'
import type { Compiled } from './model'

const resvgOpts = (c: Compiled, baseDir: string) => ({ font: { fontFiles: c.fonts.map((f) => resolve(baseDir, f.src)), loadSystemFonts: false, defaultFontFamily: c.fonts[0]?.family }, fitTo: { mode: 'original' as const } })
const rasterize = (c: Compiled, svg: string, baseDir: string) => new Resvg(svg, resvgOpts(c, baseDir)).render()

export const frameTimes = (c: Compiled, fps = c.fps) => Array.from({ length: Math.floor((c.duration * fps) / 1000) + 1 }, (_, i) => (i * 1000) / fps)

export function renderPNG(c: Compiled, t: number, baseDir: string): Buffer {
  return rasterize(c, renderSVG(c, evaluate(c, t)), baseDir).asPng()
}

// Worker body is plain JS so threads don't need a TS loader; it only rasterizes (SVG strings cost ~0.3 ms on the main thread).
const WORKER = `const { parentPort, workerData } = require('node:worker_threads'); const { Resvg } = require(workerData.resvg)
parentPort.on('message', ({ i, svg }) => { const px = new Resvg(svg, workerData.opts).render().pixels; const ab = px.buffer.slice(px.byteOffset, px.byteOffset + px.byteLength); parentPort.postMessage({ i, ab }, [ab]) })`

export const defaultWorkers = () => Math.max(1, availableParallelism() - 1)

/** Rasterize frames (in parallel when workers > 1) and hand RGBA pixels to `sink` strictly in frame order. Output is identical to serial: same SVG, same resvg, same options. */
export async function eachFrame(c: Compiled, times: number[], baseDir: string, workers = defaultWorkers(), sink: (px: Buffer, i: number) => Promise<void> | void) {
  const svg = (i: number) => renderSVG(c, evaluate(c, times[i]))
  if (workers <= 1) { for (let i = 0; i < times.length; i++) await sink(rasterize(c, svg(i), baseDir).pixels, i); return }
  const opts = resvgOpts(c, baseDir)
  const pool = Array.from({ length: Math.min(workers, times.length) }, () => new Worker(WORKER, { eval: true, workerData: { resvg: createRequire(import.meta.url).resolve('@resvg/resvg-js'), opts } }))
  const ready = new Map<number, Buffer>(), idle: Worker[] = [], window = 3 * pool.length
  let next = 0, out = 0, sinking = false
  try {
    await new Promise<void>((done, fail) => {
      // bounded: at most `window` frames are rendering or waiting for the (slow, ordered) sink
      const feed = (w: Worker) => (next < times.length && next - out < window ? w.postMessage({ i: next, svg: svg(next++) }) : idle.push(w))
      const drain = async () => {
        if (sinking) return
        sinking = true
        while (ready.has(out)) { const px = ready.get(out)!; ready.delete(out); await sink(px, out++) }
        sinking = false
        while (idle.length && next < times.length && next - out < window) feed(idle.pop()!)
        if (out === times.length) done()
      }
      for (const w of pool) {
        w.on('error', fail)
        w.on('message', ({ i, ab }: { i: number; ab: ArrayBuffer }) => { ready.set(i, Buffer.from(ab)); feed(w); drain().catch(fail) })
        feed(w); feed(w)
      }
    })
  } finally { await Promise.all(pool.map((w) => w.terminate())) }
}

export interface VideoReport { file: string; frames: number; fps: number; durationMs: number; msPerFrame: number; totalMs: number }

/** H.264 MP4 (yuv420p, faststart): plays in browsers, PowerPoint, Keynote, Google Slides. */
export async function renderMP4(c: Compiled, file: string, baseDir: string, opts: { fps?: number; crf?: number; workers?: number; onFrame?: (i: number, n: number) => void } = {}): Promise<VideoReport> {
  const fps = opts.fps ?? c.fps
  const [W, H] = c.size
  const times = frameTimes(c, fps)
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(opts.crf ?? 16), '-preset', 'medium', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'pipe'] })
  let stderr = ''
  ff.stderr.on('data', (d) => (stderr += d))
  const done = new Promise<void>((ok, fail) => ff.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}: ${stderr}`)))))
  const t0 = performance.now()
  await eachFrame(c, times, baseDir, opts.workers, async (px, i) => {
    if (!ff.stdin.write(px)) await new Promise((r) => ff.stdin.once('drain', r))
    opts.onFrame?.(i, times.length)
  })
  ff.stdin.end()
  await done
  const totalMs = performance.now() - t0
  return { file, frames: times.length, fps, durationMs: c.duration, msPerFrame: +(totalMs / times.length).toFixed(1), totalMs: Math.round(totalMs) }
}
