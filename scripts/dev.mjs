// pnpm dev / pnpm rehearse: reuse this project's running Vite dev server if there is one (Vite refuses a
// second), otherwise start one. Usage: node scripts/dev.mjs <page path>
import { readdirSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join } from 'node:path'

const page = process.argv[2] ?? '/'
const dir = join(import.meta.dirname, '../node_modules/.vite/lock')
const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
let running
try {
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const r = JSON.parse(readFileSync(join(dir, f), 'utf8'))
    const url = r.urls?.local?.[0]
    if (r.command === 'dev' && url && alive(r.pid)) { running = url; break }
  }
} catch {} // no lock dir: nothing running

if (running) {
  const url = new URL(page, running).href
  console.log(`Dev server already running; reusing it:\n  ${url}`)
  spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
} else {
  spawn('vite', ['--open', page], { stdio: 'inherit', shell: process.platform === 'win32' }).on('exit', (code) => process.exit(code ?? 0))
}
