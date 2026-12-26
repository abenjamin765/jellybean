// ui-motion CLI.
//   tsx src/cli.ts <production.ts|production.json> [--out dir] [--png ms[,ms…]] [--params file.json|{json}] [--direction name] [--layout name] [--svg ms,…] [--mp4 [--depth]] [--webm] [--mov] [--webp] [--gif] [--publish] [--title t] [--sheet cues|N] [--width px] [--inspect ms] [--fps n] [--workers n]
// Writes <out>/production.json (compiled, data-only), poster.png, frame-<ms>.png|.svg, video.mp4|.webm|.mov|.webp|.gif (webm, mov, webp, png keep alpha when background is 'none').
// --depth renders the MP4 with the WebGL depth renderer (z, camera.orbit; headless Chromium + SwiftShader); with --png, depth stills.
// --width re-renders PNG/MP4/WebP/GIF frames at that width (same aspect); --fps defaults to the production's (GIF: 25).
// Prints machine-readable JSON (diagnostics, timings) to stdout; exits 1 on compile errors.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { compile } from './compile'
import { validateCompiled, validateSource } from './validate'
import { evaluate } from './timeline'
import { index } from './layout'
import { publish } from './publish'
import { jank, renderContactSheet, renderAnimation, renderMP4, renderPNG, renderStandaloneSVG, renderVideo } from './export'
import { boxAt } from './render-svg'
import type { Compiled, Source } from './model'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : (args[i + 1] ?? '') }
const input = args[0]
if (!input || input.startsWith('--')) {
  console.error('usage: tsx src/cli.ts <production.ts|.json> [--out dir] [--png ms,…] [--params file.json|{json}] [--direction name] [--layout name] [--svg ms,…] [--mp4 [--depth]] [--webm] [--mov] [--webp] [--gif] [--publish] [--title t] [--sheet cues|N] [--width px] [--inspect ms] [--fps n] [--workers n]')
  process.exit(2)
}
const KNOWN = ['out', 'png', 'svg', 'params', 'direction', 'layout', 'inspect', 'fps', 'workers', 'width', 'title', 'sheet'], SWITCHES = ['mp4', 'depth', 'webm', 'mov', 'webp', 'gif', 'publish']
for (let i = 1; i < args.length; i++) {
  const name = args[i].slice(2)
  if (!args[i].startsWith('--') || !(KNOWN.includes(name) || SWITCHES.includes(name))) { console.error(`unknown argument "${args[i]}"`); process.exit(2) }
  if (KNOWN.includes(name)) i++
}
const baseDir = process.cwd()
const width = flag('width') ? Number(flag('width')) : undefined
const out = resolve(flag('out') ?? `out/${basename(input).replace(/\.\w+$/, '')}`)
mkdirSync(out, { recursive: true })

const src = input.endsWith('.json')
  ? (JSON.parse(readFileSync(input, 'utf8')) as Source | Compiled)
  : ((await import(pathToFileURL(resolve(input)).href)).default as Source)
// JSON is untrusted: schema-check it before anything reads it
if (input.endsWith('.json')) {
  const bad = 'tracks' in src ? validateCompiled(src) : validateSource(src)
  if (bad.length) { console.log(JSON.stringify({ diagnostics: bad }, null, 2)); process.exit(1) }
}
const params = flag('params') ? JSON.parse(flag('params')!.startsWith('{') ? flag('params')! : readFileSync(flag('params')!, 'utf8')) : undefined
const c: Compiled = 'tracks' in src ? src : compile(src, { baseDir, params, direction: flag('direction'), layout: flag('layout') })
if (!('tracks' in src)) writeFileSync(`${out}/source.json`, JSON.stringify(src)) // the portable, data-only form
const report: Record<string, unknown> = { duration: c.duration, cues: c.cues.length, tracks: Object.keys(c.tracks).length, diagnostics: c.diagnostics }
if (c.diagnostics.some((d) => d.level === 'error')) {
  console.log(JSON.stringify(report, null, 2))
  process.exit(1)
}
writeFileSync(`${out}/production.json`, JSON.stringify(c))
writeFileSync(`${out}/poster.png`, renderPNG(c, c.poster, baseDir))
report.files = [`${out}/production.json`, `${out}/poster.png`]

// --png with --depth: stills from the WebGL depth renderer (one headless page, so a still costs a frame, not a film)
const pngs = (flag('png') ?? '').split(',').filter(Boolean).map(Number)
const depthStills = pngs.length && args.includes('--depth') ? await (await import('./depth-export')).openDepth(c, baseDir) : undefined
for (const ms of pngs) {
  const f = `${out}/frame-${ms}.png`
  writeFileSync(f, depthStills ? await depthStills.png(ms) : renderPNG(c, ms, baseDir, width))
  ;(report.files as string[]).push(f)
}
await depthStills?.close()
for (const ms of (flag('svg') ?? '').split(',').filter(Boolean).map(Number)) {
  const f = `${out}/frame-${ms}.svg`
  writeFileSync(f, renderStandaloneSVG(c, ms, baseDir))
  ;(report.files as string[]).push(f)
}
const at = flag('inspect')
if (at !== undefined) {
  const frame = evaluate(c, Number(at))
  const nodes = index(c.scene)
  report.inspect = {
    t: frame.t,
    active: frame.active,
    camera: { cx: frame.values['camera:cx'], cy: frame.values['camera:cy'], zoom: frame.values['camera:zoom'] },
    cursor: { x: frame.values['cursor:x'], y: frame.values['cursor:y'] },
    bounds: Object.fromEntries([...nodes].filter(([id]) => !id.includes('_')).map(([id, n]) => [id, boxAt(n, frame.values)])), // in effect at t
  }
}
if (c.audio?.length) { // the film's sound on its own, for review (it is also muxed into every video export)
  const { renderAudio, wav } = await import('./audio')
  writeFileSync(`${out}/audio.wav`, wav(renderAudio(c)))
  ;(report.files as string[]).push(`${out}/audio.wav`)
}
const fps = flag('fps') ? Number(flag('fps')) : undefined
const workers = flag('workers') ? Number(flag('workers')) : undefined
const progress = (i: number, n: number) => i % 30 === 0 && process.stderr.write(`\rframe ${i}/${n}`)
if (args.includes('--mp4')) {
  report.mp4 = args.includes('--depth')
    ? await (await import('./depth-export')).renderDepthMP4(c, `${out}/video.mp4`, baseDir, { fps, workers }).then(async (r) => (await (await import('./audio')).muxAudio(c, r.file), r))
    : await renderMP4(c, `${out}/video.mp4`, baseDir, { fps, workers, width, onFrame: progress })
  process.stderr.write('\n')
}
// jank check on every MP4: frames that change far more than their neighbours (a pop, a flash, a jump) are listed, with the nodes that did it
if (report.mp4) report.jank = jank(`${out}/video.mp4`, c, fps)
for (const format of ['webm', 'mov'] as const) {
  if (!args.includes(`--${format}`)) continue
  report[format] = await renderVideo(c, `${out}/video.${format}`, baseDir, { format, fps, workers, width, onFrame: progress })
  process.stderr.write('\n')
}
for (const format of ['webp', 'gif'] as const) {
  if (!args.includes(`--${format}`)) continue
  report[format] = await renderAnimation(c, `${out}/video.${format}`, baseDir, { format, fps, workers, width, onFrame: progress })
  process.stderr.write('\n')
}
// --sheet cues|N: contact sheet of every cue's end (default) or N evenly spaced moments
if (flag('sheet') !== undefined) {
  const v = flag('sheet')!
  report.sheet = await renderContactSheet(c, `${out}/contact-sheet.png`, baseDir, { at: !v || v === 'cues' ? 'cues' : Number(v) })
}
// --publish: a static folder for the web (embed page + player + fonts) beside the formats exported above
if (args.includes('--publish')) {
  const title = flag('title') ?? basename(input).replace(/\.\w+$/, '')
  ;(report.files as string[]).push(...await publish(c, out, baseDir, { title, description: `${title}: an animated interface demo`, ...('tracks' in src ? {} : { source: src }) }))
}
console.log(JSON.stringify(report, null, 2))

