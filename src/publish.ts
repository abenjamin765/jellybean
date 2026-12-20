// H06 publish: a self-contained static folder for the web: the embed page, the bundled player, the
// production's fonts and poster, and downloads of every format exported from the same source.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Compiled } from './model'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

/** Bundle the player (Vite/Rollup, IIFE) so the page needs no build step or module server. */
export async function playerBundle(): Promise<string> {
  const { build } = await import('vite')
  const out = (await build({ logLevel: 'silent', configFile: false, build: { write: false, minify: true, lib: { entry: new URL('./player.ts', import.meta.url).pathname, formats: ['iife'], name: 'UIMotion' } } })) as { output: { code: string }[] }[]
  return out[0].output[0].code
}

/** The browser compiler (ES module) the player loads on its first set(): compile + fontkit, no file system. */
export async function compilerBundle(): Promise<string> {
  const { build } = await import('vite')
  const stub = new URL('./stub-node.ts', import.meta.url).pathname
  const out = (await build({ logLevel: 'silent', configFile: false, resolve: { alias: { 'node:fs': stub, 'node:path': stub, fs: stub, path: stub } }, define: { 'process.env.NODE_ENV': '"production"' },
    build: { write: false, minify: true, lib: { entry: new URL('./live.ts', import.meta.url).pathname, formats: ['es'] }, rollupOptions: { output: { codeSplitting: false } as object } } })) as { output: { code: string }[] }[]
  return out[0].output[0].code
}

export async function publish(c: Compiled, out: string, baseDir: string, o: { title: string; description: string }) {
  writeFileSync(join(out, 'player.js'), await playerBundle())
  for (const src of [...c.fonts.map((f) => f.src), ...(c.images ?? [])]) { // same relative paths as in the production, so `assets="./"` resolves them
    const to = join(out, src)
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(resolve(baseDir, src), to)
  }
  const downloads = [['video.mp4', 'MP4 (H.264) · slides, social'], ['video.webp', 'Animated WebP · web loops'], ['video.gif', 'GIF · legacy embeds'], ['poster.png', 'Poster PNG · documents, thumbnails']]
    .filter(([f]) => existsSync(join(out, f)))
  const [W, H] = c.size
  writeFileSync(join(out, 'index.html'), `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title>
<style>body{margin:0;padding:32px;background:#f4f5f8;font:15px/1.5 system-ui,sans-serif;color:#1b1d29}main{max-width:${W}px;margin:auto}
ui-production{display:block;aspect-ratio:${W}/${H};border-radius:12px;overflow:hidden;box-shadow:0 2px 14px #0002}
h1{font-size:20px;margin:0 0 16px}ul{padding:0;list-style:none;display:flex;gap:18px;flex-wrap:wrap}a{color:#4b3fd1}</style></head>
<body><main>
<h1>${esc(o.title)}</h1>
<ui-production src="production.json" assets="./" autoplay loop aria-label="${esc(o.description)}"></ui-production>
<ul>${downloads.map(([f, label]) => `<li><a href="${f}" download>${esc(label)}</a></li>`).join('')}</ul>
</main><script src="player.js"></script></body></html>
`)
  return ['index.html', 'player.js', ...c.fonts.map((f) => f.src), ...(c.images ?? [])].map((f) => join(out, f))
}
