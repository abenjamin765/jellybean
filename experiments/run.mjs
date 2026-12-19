// Phase 0 rendering spike. Renders one test scene four ways and records evidence
// to experiments/out/results.json. Run: pnpm experiments
import { Resvg } from '@resvg/resvg-js'
import { chromium } from 'playwright'
import * as fontkit from 'fontkit'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const OUT = new URL('./out/', import.meta.url).pathname
rmSync(OUT, { recursive: true, force: true })
mkdirSync(join(OUT, 'frames'), { recursive: true })
const FONT_DIR = new URL('../assets/fonts/', import.meta.url).pathname
const fontFiles = readdirSync(FONT_DIR).filter((f) => f.endsWith('.ttf')).map((f) => join(FONT_DIR, f))
const W = 960, H = 540
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16)
const results = {}

// ---- the test scene: card + shadow + clip + text + cursor + camera transform
const TEXTS = [
  { id: 'title', text: 'Search your workspace', size: 28, weight: 600 },
  { id: 'body', text: 'Quarterly revenue — Q3 “final” draft (v2)', size: 16, weight: 400 },
  { id: 'small', text: 'fi fl ffi · 12:45 PM · Ünïcödé café', size: 13, weight: 500 },
]
function scene(t) {
  // t in [0,1]: camera zooms 1 → 1.4 toward the card, cursor travels
  const s = 1 + 0.4 * t, cx = 480, cy = 270
  const cam = `translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})`
  const cur = { x: 700 - 300 * t, y: 420 - 150 * t }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="12" stdDeviation="16" flood-color="#0b1020" flood-opacity="0.18"/></filter>
    <clipPath id="clip"><rect x="200" y="120" width="560" height="300" rx="20"/></clipPath>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d5dfc"/><stop offset="1" stop-color="#c06cfc"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#f3f4f8"/>
  <g transform="${cam}">
    <rect x="200" y="120" width="560" height="300" rx="20" fill="#fff" filter="url(#shadow)"/>
    <g clip-path="url(#clip)">
      <rect x="200" y="120" width="560" height="64" fill="url(#g)"/>
      <circle cx="760" cy="420" r="90" fill="#6d5dfc" opacity="0.12"/>
    </g>
    <rect x="232" y="210" width="496" height="44" rx="10" fill="#f6f7fb" stroke="#d9dbe6" stroke-width="1"/>
    <text id="title" x="232" y="160" font-family="Inter" font-size="28" font-weight="600" fill="#fff">${TEXTS[0].text}</text>
    <text id="body" x="248" y="238" font-family="Inter" font-size="16" font-weight="400" fill="#1b1d29">${TEXTS[1].text}</text>
    <text id="small" x="232" y="300" font-family="Inter" font-size="13" font-weight="500" fill="#5b5f73">${TEXTS[2].text}</text>
  </g>
  <path transform="translate(${cur.x} ${cur.y})" d="M0 0 L0 22 L6 17 L10 26 L14 24 L10 15 L18 15 Z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
</svg>`
}

// ---- A: resvg (offline, no browser)
const resvgRender = (svg) => new Resvg(svg, { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Inter' }, fitTo: { mode: 'original' } }).render()
{
  const svg = scene(0.5)
  writeFileSync(join(OUT, 'scene.svg'), svg)
  const a = resvgRender(svg).asPng(), b = resvgRender(svg).asPng()
  writeFileSync(join(OUT, 'A-resvg.png'), a)
  const t0 = performance.now(); for (let i = 0; i < 20; i++) resvgRender(scene(i / 19)).asPng(); const ms = (performance.now() - t0) / 20
  const big = scene(0.5).replace(`width="${W}" height="${H}"`, 'width="1920" height="1080"')
  const t1 = performance.now(); for (let i = 0; i < 10; i++) resvgRender(big).asPng(); const ms1080 = (performance.now() - t1) / 10
  results.resvg = { deterministic: sha(a) === sha(b), hash: sha(a), msPerFrame960: +ms.toFixed(1), msPerFrame1080p: +ms1080.toFixed(1) }
}

// ---- B/C/D: Chromium (SVG inline, Canvas2D, HTML/CSS)
const fontFace = fontFiles.map((f) => {
  const w = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700 }[f.match(/Inter-(\w+)\.ttf/)[1]]
  return `@font-face{font-family:Inter;font-weight:${w};src:url(data:font/ttf;base64,${readFileSync(f).toString('base64')})}`
}).join('')
const page0 = (body) => `<!doctype html><style>${fontFace} html,body{margin:0;background:#f3f4f8}</style>${body}`
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
async function shoot(html, file) {
  await page.setContent(page0(html))
  await page.evaluate(() => document.fonts.ready)
  const buf = await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H } })
  if (file) writeFileSync(join(OUT, file), buf)
  return buf
}
{
  const b1 = await shoot(scene(0.5), 'B-chromium-svg.png'), b2 = await shoot(scene(0.5))
  const t0 = performance.now(); for (let i = 0; i < 20; i++) await shoot(scene(i / 19)); const ms = (performance.now() - t0) / 20
  results.chromiumSvg = { deterministic: sha(b1) === sha(b2), hash: sha(b1), msPerFrame960: +ms.toFixed(1) }
}
// C: Canvas2D — the same picture drawn imperatively
{
  const html = `<canvas id=c width=${W} height=${H}></canvas><script>
  document.fonts.load('600 28px Inter').then(()=>document.fonts.load('16px Inter')).then(()=>document.fonts.load('500 13px Inter')).then(()=>{
  const c=document.getElementById('c').getContext('2d');const t=0.5,s=1+0.4*t;
  c.fillStyle='#f3f4f8';c.fillRect(0,0,${W},${H});c.save();c.translate(480,270);c.scale(s,s);c.translate(-480,-270);
  c.save();c.shadowColor='rgba(11,16,32,.18)';c.shadowBlur=32;c.shadowOffsetY=12*s;c.fillStyle='#fff';c.beginPath();c.roundRect(200,120,560,300,20);c.fill();c.restore();
  c.save();c.beginPath();c.roundRect(200,120,560,300,20);c.clip();const g=c.createLinearGradient(200,120,760,184);g.addColorStop(0,'#6d5dfc');g.addColorStop(1,'#c06cfc');c.fillStyle=g;c.fillRect(200,120,560,64);
  c.globalAlpha=.12;c.fillStyle='#6d5dfc';c.beginPath();c.arc(760,420,90,0,7);c.fill();c.restore();
  c.fillStyle='#f6f7fb';c.strokeStyle='#d9dbe6';c.beginPath();c.roundRect(232.5,210.5,496,44,10);c.fill();c.stroke();
  c.font='600 28px Inter';c.fillStyle='#fff';c.fillText(${JSON.stringify(TEXTS[0].text)},232,160);
  c.font='400 16px Inter';c.fillStyle='#1b1d29';c.fillText(${JSON.stringify(TEXTS[1].text)},248,238);
  c.font='500 13px Inter';c.fillStyle='#5b5f73';c.fillText(${JSON.stringify(TEXTS[2].text)},232,300);c.restore();
  c.translate(550,345);c.fillStyle='#111';c.strokeStyle='#fff';c.lineWidth=1.5;c.lineJoin='round';c.fill(new Path2D('M0 0 L0 22 L6 17 L10 26 L14 24 L10 15 L18 15 Z'));c.stroke(new Path2D('M0 0 L0 22 L6 17 L10 26 L14 24 L10 15 L18 15 Z'));document.title='done'})</script>`
  await page.setContent(page0(html)); await page.waitForFunction(() => document.title === 'done')
  writeFileSync(join(OUT, 'C-chromium-canvas.png'), await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H } }))
}
// D: HTML/CSS DOM — the Stageshow-style approach
{
  const html = `<div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;font-family:Inter">
   <div style="position:absolute;inset:0;transform:translate(480px,270px) scale(1.2) translate(-480px,-270px);transform-origin:0 0">
    <div style="position:absolute;left:200px;top:120px;width:560px;height:300px;border-radius:20px;background:#fff;box-shadow:0 12px 32px rgba(11,16,32,.18);overflow:hidden">
      <div style="height:64px;background:linear-gradient(135deg,#6d5dfc,#c06cfc)"></div>
      <div style="position:absolute;left:470px;top:210px;width:180px;height:180px;border-radius:50%;background:#6d5dfc;opacity:.12"></div>
      <div style="position:absolute;left:32px;top:90px;width:494px;height:42px;border-radius:10px;background:#f6f7fb;border:1px solid #d9dbe6"></div>
      <div style="position:absolute;left:32px;top:14px;font:600 28px/1 Inter;color:#fff;white-space:nowrap">${TEXTS[0].text}</div>
      <div style="position:absolute;left:48px;top:105px;font:400 16px/1 Inter;color:#1b1d29;white-space:nowrap">${TEXTS[1].text}</div>
      <div style="position:absolute;left:32px;top:170px;font:500 13px/1 Inter;color:#5b5f73;white-space:nowrap">${TEXTS[2].text}</div>
    </div></div>
   <svg style="position:absolute;left:550px;top:345px;overflow:visible" width=1 height=1><path d="M0 0 L0 22 L6 17 L10 26 L14 24 L10 15 L18 15 Z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg></div>`
  await shoot(html, 'D-chromium-dom.png')
}

// ---- parity: SSIM of each against the browser SVG reference (ffmpeg)
const ssim = (a, b) => {
  const r = execFileSync('ffmpeg', ['-hide_banner', '-i', join(OUT, a), '-i', join(OUT, b), '-lavfi', 'ssim', '-f', 'null', '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  return r
}
const ssimOf = (a, b) => {
  try { execFileSync('ffmpeg', ['-hide_banner', '-i', join(OUT, a), '-i', join(OUT, b), '-lavfi', 'ssim', '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] }) } catch {}
  const err = execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${join(OUT, a)}" -i "${join(OUT, b)}" -lavfi ssim -f null - 2>&1 | grep -o 'All:[0-9.]*'`], { encoding: 'utf8' })
  return +err.trim().slice(4)
}
results.ssimVsChromiumSvg = { resvg: ssimOf('A-resvg.png', 'B-chromium-svg.png'), canvas: ssimOf('C-chromium-canvas.png', 'B-chromium-svg.png'), dom: ssimOf('D-chromium-dom.png', 'B-chromium-svg.png') }
// visual diff image resvg vs chromium
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(OUT, 'A-resvg.png'), '-i', join(OUT, 'B-chromium-svg.png'), '-filter_complex', 'blend=all_mode=difference,eq=contrast=6', join(OUT, 'diff-resvg-vs-chromium.png')])

// ---- text measurability: fontkit (pure Node) vs browser SVG getComputedTextLength
const fonts = Object.fromEntries(fontFiles.map((f) => [{ Regular: 400, Medium: 500, SemiBold: 600, Bold: 700 }[f.match(/Inter-(\w+)\.ttf/)[1]], fontkit.openSync(f)]))
const fk = ({ text, size, weight }) => { const f = fonts[weight]; return (f.layout(text).advanceWidth / f.unitsPerEm) * size }
await page.setContent(page0(scene(0)))
await page.evaluate(() => document.fonts.ready)
const browserW = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, document.getElementById(id).getComputedTextLength()])), TEXTS.map((t) => t.id))
results.textWidth = TEXTS.map((t) => ({ id: t.id, fontkit: +fk(t).toFixed(2), chromium: +browserW[t.id].toFixed(2), deltaPx: +(fk(t) - browserW[t.id]).toFixed(2) }))
// resvg's own bbox of a text-only SVG, for a third opinion
results.textWidth.forEach((r, i) => {
  const t = TEXTS[i]
  const bb = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="100"><text x="10" y="50" font-family="Inter" font-size="${t.size}" font-weight="${t.weight}">${t.text}</text></svg>`, { font: { fontFiles, loadSystemFonts: false } }).getBBox()
  r.resvgInk = +bb.width.toFixed(2)
})

// ---- seek determinism in resvg: frame 37 rendered directly vs after rendering 0..36
{
  const direct = sha(resvgRender(scene(37 / 59)).asPng())
  for (let i = 0; i < 37; i++) resvgRender(scene(i / 59))
  const after = sha(resvgRender(scene(37 / 59)).asPng())
  results.seekDeterminism = { direct, afterSequential: after, equal: direct === after }
}

// ---- offline frames → ffmpeg (MP4 H.264 yuv420p, GIF, animated WebP)
{
  const N = 60, t0 = performance.now()
  for (let i = 0; i < N; i++) writeFileSync(join(OUT, 'frames', `f${String(i).padStart(4, '0')}.png`), resvgRender(scene(i / (N - 1))).asPng())
  const renderMs = performance.now() - t0, t1 = performance.now()
  const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(OUT, 'frames/f%04d.png'), ...a])
  ff('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', join(OUT, 'spike.mp4'))
  const encMs = performance.now() - t1
  ff('-vf', 'split[a][b];[a]palettegen[p];[b][p]paletteuse', join(OUT, 'spike.gif'))
  let webp = 'ok'; try { ff('-c:v', 'libwebp_anim', '-loop', '0', '-lossless', '0', '-q:v', '80', join(OUT, 'spike.webp')) } catch (e) { webp = 'libwebp_anim unavailable: ' + String(e.stderr || e).slice(0, 120) }
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_streams', join(OUT, 'spike.mp4')], { encoding: 'utf8' })).streams[0]
  results.export = { frames: N, renderMsTotal: Math.round(renderMs), encodeMs: Math.round(encMs), mp4: { codec: probe.codec_name, pix_fmt: probe.pix_fmt, nb_frames: +probe.nb_frames, w: probe.width, h: probe.height }, webp }
}
await browser.close()
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2))
console.log(JSON.stringify(results, null, 2))
