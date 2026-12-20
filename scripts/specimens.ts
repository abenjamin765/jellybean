// Compile every gallery specimen (examples/specimens/*.ts) for the website, with the player and fonts.
//   tsx scripts/specimens.ts <out dir>
// Writes <out>/<name>.json (and <name>.<variant>.json), <out>/specimens.json (titles, lines, cues, durations),
// <out>/hero.json (examples/hello.ts), <out>/player.js and the fonts and images the films use. Fails on any compile error or warning.
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { compile } from '../src/compile'
import { playerBundle } from '../src/publish'
import type { Compiled, Source } from '../src/model'
import type { Meta } from '../examples/specimens/kit'

const out = resolve(process.argv[2] ?? 'out/specimens')
const dir = resolve('examples/specimens'), baseDir = process.cwd()
const ORDER = ['words', 'entrances', 'stagger', 'hide', 'click', 'typing', 'grow', 'score', 'relayout', 'highlight', 'drag', 'morph', 'keyed', 'camera', 'screen', 'images', 'layouts', 'params', 'direction', 'capture']
mkdirSync(out, { recursive: true })

const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'kit.ts').map((f) => f.slice(0, -3))
const missing = files.filter((f) => !ORDER.includes(f)).concat(ORDER.filter((f) => !files.includes(f)))
if (missing.length) throw new Error(`specimens not in ORDER, or ORDER names without a file: ${missing.join(', ')}`)

const manifest = [], assets = new Set<string>()
let failed = false
const emit = (name: string, c: Compiled) => {
  for (const d of c.diagnostics) { console.error(`${name}: ${d.level} ${d.code} ${d.message}`); failed = true }
  writeFileSync(join(out, `${name}.json`), JSON.stringify(c))
  for (const s of [...c.fonts.map((f) => f.src), ...(c.images ?? [])]) assets.add(s)
}
for (const name of ORDER) {
  const mod = await import(pathToFileURL(join(dir, `${name}.ts`)).href) as { default: Source; meta: Meta }
  const variants = mod.meta.variants ?? [{ label: '', options: {} }]
  const films = variants.map((v, i) => {
    const file = variants.length > 1 ? `${name}.${i}` : name
    const c = compile(mod.default, { baseDir, ...v.options })
    emit(file, c)
    return { file: `${file}.json`, label: v.label, size: c.size, duration: c.duration }
  })
  manifest.push({ name, title: mod.meta.title, line: mod.meta.line, cue: mod.meta.cue, films })
}
// the landing page's hero: the getting-started example, as the docs show it
emit('hero', compile((await import(pathToFileURL(resolve('examples/hello.ts')).href)).default as Source, { baseDir }))
writeFileSync(join(out, 'specimens.json'), JSON.stringify(manifest, null, 2) + '\n')
writeFileSync(join(out, 'player.js'), await playerBundle())
assets.add('assets/fonts/LICENSE-Inter.txt') // the fonts' licence (SIL OFL) travels with them
for (const s of assets) { mkdirSync(dirname(join(out, s)), { recursive: true }); copyFileSync(resolve(baseDir, s), join(out, s)) }
console.log(`${manifest.length} specimens → ${out}`)
if (failed) process.exit(1)
