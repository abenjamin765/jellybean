// H06 publish: a self-contained static folder for the web: the embed page, the bundled player, the
// production's fonts and poster, and downloads of every format exported from the same source.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { assetPath } from './asset'
import { dirname, join, resolve } from 'node:path'
import type { Compiled, Source } from './model'
import type { Param } from './params'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

/** Bundle the player (Vite/Rollup, IIFE) so the page needs no build step or module server. */
export async function playerBundle(): Promise<string> {
  const built = new URL('./player.js', import.meta.url) // an installed package ships it prebuilt beside this module
  if (existsSync(built)) return readFileSync(built, 'utf8')
  const { build } = await import('vite')
  const out = (await build({ logLevel: 'silent', configFile: false, build: { write: false, minify: true, lib: { entry: new URL('./player.ts', import.meta.url).pathname, formats: ['iife'], name: 'UIMotion' } } })) as { output: { code: string }[] }[]
  return out[0].output[0].code
}

/** The browser compiler (ES module) the player loads on its first set(): compile + fontkit, no file system. */
export async function compilerBundle(): Promise<string> {
  const built = new URL('./compiler.js', import.meta.url) // an installed package ships it prebuilt beside this module
  if (existsSync(built)) return readFileSync(built, 'utf8')
  const { build } = await import('vite')
  const stub = new URL('./stub-node.ts', import.meta.url).pathname
  const out = (await build({ logLevel: 'silent', configFile: false, resolve: { alias: { 'node:fs': stub, 'node:path': stub, fs: stub, path: stub } }, define: { 'process.env.NODE_ENV': '"production"' },
    build: { write: false, minify: true, lib: { entry: new URL('./live.ts', import.meta.url).pathname, formats: ['es'] }, rollupOptions: { output: { codeSplitting: false } as object } } })) as { output: { code: string }[] }[]
  return out[0].output[0].code
}

/**
 * The published folder: the embed page, player.js, the production's fonts and images, and downloads of every
 * format exported beside it. With the source (`o.source`), the page also shows what an embed can do: live
 * parameters (compiler.js + source.json, loaded on first change), scroll-driven playback, and, for a
 * transparent production, the film over a pattern.
 */
export async function publish(c: Compiled, out: string, baseDir: string, o: { title: string; description: string; source?: Source }) {
  writeFileSync(join(out, 'player.js'), await playerBundle())
  const files = ['index.html', 'player.js']
  if (o.source) {
    writeFileSync(join(out, 'compiler.js'), await compilerBundle())
    writeFileSync(join(out, 'source.json'), JSON.stringify(o.source))
    files.push('compiler.js', 'source.json')
  }
  for (const src of [...c.fonts.map((f) => f.src), ...(c.images ?? [])]) { // same relative paths as in the production, so `assets="./"` resolves them
    const to = join(out, src)
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(assetPath(baseDir, src), to)
  }
  const downloads = [['video.mp4', 'MP4 (H.264) · slides, social'], ['video.webm', 'WebM (VP9, alpha) · web, transparent'], ['video.mov', 'MOV (ProRes 4444, alpha) · video editors'],
    ['video.webp', 'Animated WebP · web loops'], ['video.gif', 'GIF · legacy embeds'], ['poster.png', 'Poster PNG · documents, thumbnails']]
    .filter(([f]) => existsSync(join(out, f)))
  const [W, H] = c.size
  const clear = c.background === 'none' || /^#[0-9a-f]{6}00$/i.test(c.background) || /^#[0-9a-f]{3}0$/i.test(c.background)
  // parameters a viewer can try: words and numbers first, then the theme's colours
  const params = Object.entries(o.source?.params ?? {})
  const input = ([k, d]: [string, Param]) => `<label>${esc(d.description ?? k)}<input data-param="${esc(k)}" ${d.type === 'color' ? 'type="color"' : d.type === 'number' ? `type="number"${d.min !== undefined ? ` min="${d.min}"` : ''}${d.max !== undefined ? ` max="${d.max}"` : ''}` : 'type="text"'} value="${esc(String(d.default))}"></label>`
  const words = params.filter(([, d]) => d.type !== 'color'), colours = params.filter(([, d]) => d.type === 'color')
  const embed = (extra: string) => `<ui-production src="production.json" assets="./" ${extra} aria-label="${esc(o.description)}"></ui-production>`
  writeFileSync(join(out, 'index.html'), `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title>
<style>body{margin:0;padding:32px;background:#f4f5f8;font:15px/1.5 system-ui,sans-serif;color:#1b1d29}main{max-width:${W}px;margin:auto}
ui-production{display:block;aspect-ratio:${W}/${H};border-radius:12px;overflow:hidden;box-shadow:0 2px 14px #0002}
.clear ui-production{box-shadow:none;background:repeating-conic-gradient(#e3e5ec 0 25%,#f8f9fb 0 50%) 0 0/24px 24px}
h1{font-size:20px;margin:0 0 16px}h2{font-size:16px;margin:40px 0 8px}p{color:#5b5f73;margin:0 0 12px}
ul{padding:0;list-style:none;display:flex;gap:18px;flex-wrap:wrap}a{color:#4b3fd1}code{font-size:13px;background:#e9eaf0;padding:1px 5px;border-radius:4px}
form{display:flex;gap:14px;flex-wrap:wrap;align-items:end;margin:12px 0}label{display:grid;gap:4px;font-size:13px;color:#5b5f73}
input[type=text],input[type=number]{font:inherit;padding:6px 8px;border:1px solid #d7d9e2;border-radius:6px;min-width:180px}input[type=color]{width:44px;height:32px;border:0;padding:0;background:none}
details{margin-top:8px}.track{height:${Math.round(2.6 * H)}px}.sticky{position:sticky;top:8vh}.ms{font-variant-numeric:tabular-nums}</style></head>
<body><main${clear ? ' class="clear"' : ''}>
<h1>${esc(o.title)}</h1>
${embed(`id="film" autoplay loop`)}
<ul>${downloads.map(([f, label]) => `<li><a href="${f}" download>${esc(label)}</a></li>`).join('')}</ul>
${clear ? `<p>Transparent: the pattern shows through. WebM, MOV, WebP and PNG keep the alpha.</p>` : ''}
${params.length ? `<h2>Live parameters</h2>
<p>Change a value: the player recompiles in the page (<code>player.set({ … })</code> or <code>data-param-*</code> on the embed). <span class="ms" id="ms"></span></p>
<form id="params">${words.map(input).join('')}</form>
${colours.length ? `<details><summary>Theme colours</summary><form id="colours">${colours.map(input).join('')}</form></details>` : ''}` : ''}
<h2>Scroll-driven</h2>
<p>With <code>scroll</code> on the embed, time follows the page: scroll down to play, up to rewind. Reduced motion keeps the poster frame.</p>
<div class="track" id="track"><div class="sticky">${embed('scroll="#track"')}</div></div>
</main><script src="player.js"></script>
<script>
for (const el of document.querySelectorAll('[data-param]')) el.addEventListener('input', async () => {
  const v = el.type === 'number' ? +el.value : el.value
  const ms = await Promise.all([...document.querySelectorAll('ui-production')].map((p) => p.set({ [el.dataset.param]: v })))
  document.getElementById('ms').textContent = 'Recompiled in ' + Math.round(ms[0]) + ' ms.'
})
</script></body></html>
`)
  return [...files, ...c.fonts.map((f) => f.src), ...(c.images ?? [])].map((f) => join(out, f))
}
