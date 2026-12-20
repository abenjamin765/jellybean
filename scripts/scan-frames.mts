// Find the frame that crashes resvg: renders every `step` ms at low res, printing each time first. Usage: tsx scripts/scan-frames.mts <film.ts> [step]
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderSVG } from '../src/render-svg'
import { writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
const mod = await import(process.argv[2]); const c = compile(mod.default, { baseDir: process.cwd() })
const step = Number(process.argv[3] ?? 100)
for (let t = 0; t <= c.duration; t += step) { const s = renderSVG(c, evaluate(c, t)); writeFileSync('out/scan-last.svg', s); process.stdout.write(t + ' '); new Resvg(s, { fitTo: { mode: 'width', value: 192 } }).render() }
