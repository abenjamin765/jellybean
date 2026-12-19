// Offline export: evaluate → renderSVG → resvg (no browser) → PNG or raw RGBA piped to FFmpeg.
import { Resvg } from '@resvg/resvg-js'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { evaluate } from './timeline'
import { renderSVG } from './render-svg'
import type { Compiled } from './model'

const rasterize = (c: Compiled, svg: string, baseDir: string) =>
  new Resvg(svg, { font: { fontFiles: c.fonts.map((f) => resolve(baseDir, f.src)), loadSystemFonts: false, defaultFontFamily: c.fonts[0]?.family }, fitTo: { mode: 'original' } }).render()

export const frameTimes = (c: Compiled, fps = c.fps) => Array.from({ length: Math.floor((c.duration * fps) / 1000) + 1 }, (_, i) => (i * 1000) / fps)

export function renderPNG(c: Compiled, t: number, baseDir: string): Buffer {
  return rasterize(c, renderSVG(c, evaluate(c, t)), baseDir).asPng()
}

export interface VideoReport { file: string; frames: number; fps: number; durationMs: number; msPerFrame: number; totalMs: number }

/** H.264 MP4 (yuv420p, faststart): plays in browsers, PowerPoint, Keynote, Google Slides. */
export async function renderMP4(c: Compiled, file: string, baseDir: string, opts: { fps?: number; crf?: number; onFrame?: (i: number, n: number) => void } = {}): Promise<VideoReport> {
  const fps = opts.fps ?? c.fps
  const [W, H] = c.size
  const times = frameTimes(c, fps)
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(opts.crf ?? 16), '-preset', 'medium', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'pipe'] })
  let stderr = ''
  ff.stderr.on('data', (d) => (stderr += d))
  const done = new Promise<void>((ok, fail) => ff.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}: ${stderr}`)))))
  const t0 = performance.now()
  for (let i = 0; i < times.length; i++) {
    const px = rasterize(c, renderSVG(c, evaluate(c, times[i])), baseDir).pixels
    if (!ff.stdin.write(px)) await new Promise((r) => ff.stdin.once('drain', r))
    opts.onFrame?.(i, times.length)
  }
  ff.stdin.end()
  await done
  const totalMs = performance.now() - t0
  return { file, frames: times.length, fps, durationMs: c.duration, msPerFrame: +(totalMs / times.length).toFixed(1), totalMs: Math.round(totalMs) }
}
