// ui-motion CLI.
//   tsx src/cli.ts <production.ts|production.json> [--out dir] [--png ms[,ms…]] [--mp4] [--inspect ms] [--fps n] [--workers n]
// Writes <out>/production.json (compiled, data-only), poster.png, frame-<ms>.png, video.mp4.
// Prints machine-readable JSON (diagnostics, timings) to stdout; exits 1 on compile errors.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { compile } from './compile'
import { evaluate } from './timeline'
import { index } from './layout'
import { renderMP4, renderPNG } from './export'
import { boxAt } from './render-svg'
import type { Compiled, Source } from './model'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : (args[i + 1] ?? '') }
const input = args[0]
if (!input || input.startsWith('--')) {
  console.error('usage: tsx src/cli.ts <production.ts|.json> [--out dir] [--png ms,…] [--mp4] [--inspect ms] [--fps n] [--workers n]')
  process.exit(2)
}
const baseDir = process.cwd()
const out = resolve(flag('out') ?? `out/${basename(input).replace(/\.\w+$/, '')}`)
mkdirSync(out, { recursive: true })

const src = input.endsWith('.json')
  ? (JSON.parse(readFileSync(input, 'utf8')) as Source | Compiled)
  : ((await import(pathToFileURL(resolve(input)).href)).default as Source)
const c: Compiled = 'tracks' in src ? src : compile(src, { baseDir })
const report: Record<string, unknown> = { duration: c.duration, cues: c.cues.length, tracks: Object.keys(c.tracks).length, diagnostics: c.diagnostics }
if (c.diagnostics.some((d) => d.level === 'error')) {
  console.log(JSON.stringify(report, null, 2))
  process.exit(1)
}
writeFileSync(`${out}/production.json`, JSON.stringify(c))
writeFileSync(`${out}/poster.png`, renderPNG(c, c.poster, baseDir))
report.files = [`${out}/production.json`, `${out}/poster.png`]

for (const ms of (flag('png') ?? '').split(',').filter(Boolean).map(Number)) {
  const f = `${out}/frame-${ms}.png`
  writeFileSync(f, renderPNG(c, ms, baseDir))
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
if (args.includes('--mp4')) {
  const fps = flag('fps') ? Number(flag('fps')) : undefined
  const workers = flag('workers') ? Number(flag('workers')) : undefined
  report.mp4 = await renderMP4(c, `${out}/video.mp4`, baseDir, { fps, workers, onFrame: (i, n) => i % 30 === 0 && process.stderr.write(`\rframe ${i}/${n}`) })
  process.stderr.write('\n')
}
console.log(JSON.stringify(report, null, 2))
