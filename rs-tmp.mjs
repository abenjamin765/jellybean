import { Resvg } from '@resvg/resvg-js'
import { readFileSync } from 'node:fs'
let s = readFileSync(process.argv[2], 'utf8')
for (const m of process.argv.slice(3)) s = s.replace(new RegExp(m, 'g'), '')
try { new Resvg(s, { font: { loadSystemFonts: false } }).render(); console.log('ok', process.argv.slice(3)) } catch (e) { console.log('err', e.message) }
