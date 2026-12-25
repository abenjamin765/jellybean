// Offline export: evaluate → renderSVG → resvg (no browser) → PNG or raw RGBA piped to FFmpeg.
import { Resvg } from '@resvg/resvg-js'
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Worker } from 'node:worker_threads'
import { createRequire } from 'node:module'
import { availableParallelism } from 'node:os'
import { evaluate } from './timeline'
import { renderSVG } from './render-svg'
import { createMeasurer, graphemes, type Measurer } from './text'
import type { Compiled } from './model'
import { muxAudio } from './audio'

// resvg matches fonts by the family name inside each file, not by the production's declared family (which the
// browser player uses via FontFace). So each text run is renamed to the file our measurer resolved it to:
// declared 'Brand Sans' 600 italic → whatever 'BrandSans-SemiBoldItalic.ttf' calls itself.
const measurers = new WeakMap<Compiled, Measurer>()
const measurerOf = (c: Compiled, baseDir: string) => { let m = measurers.get(c); if (!m) measurers.set(c, (m = createMeasurer(c.fonts, baseDir))); return m }
// images are embedded as data URIs: resvg gets the same bytes with no file lookups, and standalone SVG frames are self-contained
const uris = new Map<string, string>()
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }
const dataUri = (baseDir: string) => (src: string) => {
  const file = resolve(baseDir, src)
  let u = uris.get(file)
  if (!u) uris.set(file, (u = `data:${MIME[src.split('.').pop()!.toLowerCase()]};base64,${readFileSync(file).toString('base64')}`))
  return u
}
const RUN = /font-family="([^"]*)" font-size="([^"]+)" font-weight="([^"]+)"( font-style="italic")?/g
/** The frame's SVG with font families as the font files name them (for resvg). */
export function exportSVG(c: Compiled, t: number, baseDir: string) {
  const m = measurerOf(c, baseDir)
  return renderSVG(c, evaluate(c, t), { href: dataUri(baseDir) }).replace(RUN, (all, family, size, weight, italic) =>
    all.replace(`font-family="${family}"`, `font-family="${m.fileFamily({ family: unesc(family), size: +size, weight: +weight, style: italic ? 'italic' : 'normal' }).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`))
}
const resvgOpts = (c: Compiled, baseDir: string, width?: number) => ({ font: { fontFiles: c.fonts.map((f) => resolve(baseDir, f.src)), loadSystemFonts: false, defaultFontFamily: c.fonts[0] ? measurerOf(c, baseDir).fileFamily({ ...c.fonts[0], size: 16 }) : undefined }, fitTo: width ? { mode: 'width' as const, value: width } : { mode: 'original' as const } })
const rasterize = (c: Compiled, svg: string, baseDir: string, width?: number) => new Resvg(svg, resvgOpts(c, baseDir, width)).render()

/** Frames from 0 through `duration`; a loop leaves out a frame at `duration` (it is frame 0 again). */
export const frameTimes = (c: Compiled, fps = c.fps) => Array.from({ length: c.loop ? Math.ceil((c.duration * fps) / 1000) : Math.floor((c.duration * fps) / 1000) + 1 }, (_, i) => (i * 1000) / fps)

/** `width` re-renders the vector frame at that width (same aspect), not a resample. */
export function renderPNG(c: Compiled, t: number, baseDir: string, width?: number): Buffer {
  return rasterize(c, exportSVG(c, t, baseDir), baseDir, width).asPng()
}

// Worker body is plain JS so threads don't need a TS loader; it only rasterizes (SVG strings cost ~0.3 ms on the main thread).
const WORKER = `const { parentPort, workerData } = require('node:worker_threads'); const { Resvg } = require(workerData.resvg)
parentPort.on('message', ({ i, svg }) => { const px = new Resvg(svg, workerData.opts).render().pixels; const ab = px.buffer.slice(px.byteOffset, px.byteOffset + px.byteLength); parentPort.postMessage({ i, ab }, [ab]) })`

export const defaultWorkers = () => Math.max(1, availableParallelism() - 1)

/** Rasterize frames (in parallel when workers > 1) and hand RGBA pixels to `sink` strictly in frame order. Output is identical to serial: same SVG, same resvg, same options. */
export async function eachFrame(c: Compiled, times: number[], baseDir: string, workers = defaultWorkers(), sink: (px: Buffer, i: number) => Promise<void> | void, width?: number) {
  const svg = (i: number) => exportSVG(c, times[i], baseDir)
  if (workers <= 1) { for (let i = 0; i < times.length; i++) await sink(rasterize(c, svg(i), baseDir, width).pixels, i); return }
  const opts = resvgOpts(c, baseDir, width)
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

const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')

/** A self-contained SVG frame: same as the player's frame, with text outlined from the production's fonts so it renders identically without them installed. */
export function renderStandaloneSVG(c: Compiled, t: number, baseDir: string): string {
  const m = measurerOf(c, baseDir)
  return renderSVG(c, evaluate(c, t), { href: dataUri(baseDir) }).replace(
    /<text x="([^"]+)" y="([^"]+)" font-family="([^"]*)" font-size="([^"]+)" font-weight="([^"]+)"( font-style="italic")?(?: letter-spacing="([^"]+)")? (.*?) xml:space="preserve">(.*?)<\/text>/g,
    (_, x, y, family, size, weight, italic, ls, attrs, text) => {
      const font = { family: unesc(family), size: +size, weight: +weight, style: italic ? 'italic' as const : 'normal' as const, letterSpacing: ls ? +ls : undefined }
      // centred runs (selection size labels): an outline starts at x, so shift it back by half its advance
      const dx = attrs.includes('text-anchor="middle"') ? (m.advances(graphemes(unesc(text)), font).at(-1) ?? 0) / 2 : 0
      return `<path transform="translate(${+x - dx} ${y})" d="${m.outline(unesc(text), font)}" ${attrs.replace(' text-anchor="middle"', '')}/>`
    })
}

export interface VideoReport { file: string; frames: number; fps: number; durationMs: number; msPerFrame: number; totalMs: number }

/** H.264 MP4 (yuv420p, faststart): plays in browsers, PowerPoint, Keynote, Google Slides. No alpha: a transparent background comes out black. */
export const renderMP4 = (c: Compiled, file: string, baseDir: string, opts: VideoOpts = {}) => renderVideo(c, file, baseDir, { ...opts, format: 'mp4' })

type VideoOpts = { fps?: number; crf?: number; workers?: number; width?: number; onFrame?: (i: number, n: number) => void }
/** Encoder arguments per container. webm and mov keep alpha (a production with background 'none'):
 *  VP9 yuva420p plays transparent in Chrome/Firefox/Edge; ProRes 4444 is for video editors (Final Cut, Premiere, Resolve, After Effects). */
const CODECS = {
  mp4: ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-movflags', '+faststart'],
  webm: ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-row-mt', '1', '-auto-alt-ref', '0'],
  mov: ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16', '-vendor', 'apl0'],
} as const

export async function renderVideo(c: Compiled, file: string, baseDir: string, opts: VideoOpts & { format: keyof typeof CODECS }): Promise<VideoReport> {
  const fps = opts.fps ?? c.fps
  // H.264 4:2:0 needs even dimensions
  const even = (v: number) => 2 * Math.round(v / 2)
  const W = even(opts.width ?? c.size[0]), H = even((W * c.size[1]) / c.size[0])
  if (W !== c.size[0] && Math.abs(W / H - c.size[0] / c.size[1]) > 0.01) throw new Error(`--width ${W} gives ${W}×${H}, which distorts the ${c.size.join('×')} aspect`)
  const times = frameTimes(c, fps)
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-',
    ...CODECS[opts.format], ...(opts.format === 'mov' ? [] : ['-crf', String(opts.crf ?? (opts.format === 'webm' ? 24 : 16))]), file], { stdio: ['pipe', 'inherit', 'pipe'] })
  let stderr = ''
  ff.stderr.on('data', (d) => (stderr += d))
  const done = new Promise<void>((ok, fail) => ff.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}: ${stderr}`)))))
  const t0 = performance.now()
  await eachFrame(c, times, baseDir, opts.workers, async (px, i) => {
    if (px.length !== W * H * 4) throw new Error(`frame is ${px.length / 4 / H} px wide, expected ${W}`)
    if (!ff.stdin.write(px)) await new Promise((r) => ff.stdin.once('drain', r))
    opts.onFrame?.(i, times.length)
  }, W === c.size[0] ? undefined : W)
  ff.stdin.end()
  await done
  await muxAudio(c, file)
  const totalMs = performance.now() - t0
  return { file, frames: times.length, fps, durationMs: c.duration, msPerFrame: +(totalMs / times.length).toFixed(1), totalMs: Math.round(totalMs) }
}

export interface AnimationReport { file: string; format: 'webp' | 'gif'; width: number; height: number; frames: number; fps: number; durationMs: number; bytes: number; totalMs: number }

/** Frame delays whose running sum tracks real time at the format's clock (GIF counts in 10 ms ticks), so a 30 fps GIF does not drift. */
export const frameDelays = (n: number, fps: number, tick: number) =>
  Array.from({ length: n }, (_, i) => tick * (Math.round(((i + 1) * 1000) / fps / tick) - Math.round((i * 1000) / fps / tick)))

/** Looping animated WebP or GIF (sharp / libvips: libwebp, cgif + libimagequant). Frames are held in memory: use width/fps to size it.
 *  WebP is lossless unless `quality` is set: lossy animated WebP streaks flat UI (mean error 2.4/255, visible ghosting) for ~25 % fewer bytes. */
export async function renderAnimation(c: Compiled, file: string, baseDir: string, opts: { format: 'webp' | 'gif'; fps?: number; width?: number; workers?: number; quality?: number; onFrame?: (i: number, n: number) => void }): Promise<AnimationReport> {
  const { format } = opts
  const fps = opts.fps ?? (format === 'gif' ? Math.min(c.fps, 25) : c.fps)
  if (format === 'gif' && fps > 50) throw new Error('GIF cannot play faster than 50 fps (browsers clamp shorter delays); use --fps ≤ 50')
  const W = Math.round(opts.width ?? c.size[0]), H = Math.round((W * c.size[1]) / c.size[0])
  const times = frameTimes(c, fps)
  const frameBytes = W * H * 4
  if (frameBytes * times.length > 2 ** 31) throw new Error(`${times.length} frames at ${W}×${H} need ${(frameBytes * times.length / 2 ** 30).toFixed(1)} GB in memory; lower --width or --fps`)
  const all = Buffer.allocUnsafe(frameBytes * times.length)
  const t0 = performance.now()
  await eachFrame(c, times, baseDir, opts.workers, (px, i) => { px.copy(all, i * frameBytes); opts.onFrame?.(i, times.length) }, W === c.size[0] ? undefined : W)
  const { default: sharp } = await import('sharp')
  const delay = frameDelays(times.length, fps, format === 'gif' ? 10 : 1)
  const img = sharp(all, { raw: { width: W, height: H * times.length, channels: 4, pageHeight: H }, limitInputPixels: false })
  const out = format === 'gif' ? img.gif({ loop: 0, delay, effort: 7 }) : img.webp({ loop: 0, delay, effort: 4, ...(opts.quality ? { quality: opts.quality } : { lossless: true }) })
  const info = await out.toFile(file)
  return { file, format, width: W, height: H, frames: times.length, fps, durationMs: delay.reduce((a, b) => a + b, 0), bytes: info.size, totalMs: Math.round(performance.now() - t0) }
}

/** A contact sheet: one labelled cell per moment, by default the end of every cue (where each beat has landed). */
export async function renderContactSheet(c: Compiled, file: string, baseDir: string, o: { at?: 'cues' | number; cols?: number; cellWidth?: number } = {}) {
  const at = o.at ?? 'cues'
  const moments = at === 'cues'
    ? c.cues.filter((q, i, all) => all.findIndex((x) => x.t1 === q.t1) === i).sort((a, b) => a.t1 - b.t1) // in time order
        .map((q) => ({ t: Math.max(q.t0, q.t1 - 1), label: `${q.action} ${q.target?.split('.').at(-1) ?? ''}` })) // a cut (t0 = t1) shows its result
    : Array.from({ length: at }, (_, i) => ({ t: Math.round((i * c.duration) / Math.max(1, at - 1)), label: '' }))
  const cw = o.cellWidth ?? 400, ch = Math.round((cw * c.size[1]) / c.size[0]), lh = 22, pad = 12
  const cols = o.cols ?? Math.min(4, moments.length), rows = Math.ceil(moments.length / cols)
  const W = cols * (cw + pad) + pad, H = rows * (ch + lh + pad) + pad
  const { default: sharp } = await import('sharp')
  const cells = moments.map((m, i) => ({ ...m, x: pad + (i % cols) * (cw + pad), y: pad + Math.floor(i / cols) * (ch + lh + pad) }))
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const labels = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${cells.map((m) =>
    `<text x="${m.x}" y="${m.y + ch + 16}" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#3a3f52"><tspan font-weight="bold">${(m.t / 1000).toFixed(2)}s</tspan>  ${esc(m.label)}</text>`).join('')}</svg>`
  await sharp({ create: { width: W, height: H, channels: 3, background: '#f4f5f8' } })
    .composite([...cells.map((m) => ({ input: renderPNG(c, m.t, baseDir, cw), left: m.x, top: m.y })), { input: Buffer.from(labels), left: 0, top: 0 }])
    .png().toFile(file)
  return { file, cells: cells.length, times: cells.map((m) => m.t) }
}

/** Times (s) where a frame changes at least 4× more than the median of the 10 frames around it, from ffmpeg's scene score. */
export function jank(file: string) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-vf', "scale=480:-1,select='gte(scene,0)',metadata=print:key=lavfi.scene_score", '-an', '-f', 'null', '-'], { encoding: 'utf8' })
  const ts = [...r.stderr.matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]), sc = [...r.stderr.matchAll(/scene_score=([\d.]+)/g)].map((m) => +m[1])
  return sc.flatMap((s, i) => {
    const lo = Math.max(1, i - 5), near = sc.slice(lo, i + 6).filter((_, j) => j !== i - lo).sort((a, b) => a - b)
    return i > 1 && s > 0.02 && s > 4 * (near[near.length >> 1] ?? 0) ? [{ t: ts[i], score: +s.toFixed(3) }] : []
  })
}

