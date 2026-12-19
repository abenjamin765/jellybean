// Image nodes: bundled files (same path rules as fonts), cover/contain/fill, rounded and circle masks;
// png and jpg (resvg can't decode webp); identical in export (resvg, data URIs) and the browser player (published folder); standalone SVG self-contained.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { chromium, type Browser } from 'playwright'
import { compile } from '../src/compile'
import { renderPNG, renderStandaloneSVG } from '../src/export'
import { publish } from '../src/publish'
import { group, image, production, wait } from '../src/author'
import { Avatar, INTER } from '../src/props'

const repo = new URL('..', import.meta.url).pathname
const dir = mkdtempSync(join(tmpdir(), 'images-'))
const ssim = (a: string, b: string) => +execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${a}" -i "${b}" -lavfi ssim -f null - 2>&1 | grep -o 'All:[0-9.]*' | cut -c5-`], { encoding: 'utf8' })

// 200×100: red left half, blue right half, a green band along the top 10 px
const W = 200, H = 100, px = Buffer.alloc(W * H * 3)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.set(y < 10 ? [0, 200, 0] : x < 100 ? [230, 0, 0] : [0, 0, 230], (y * W + x) * 3)

let c: ReturnType<typeof compile>
let pixels: Buffer
const at = (x: number, y: number) => [...pixels.subarray((y * 500 + x) * 4, (y * 500 + x) * 4 + 3)]
const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 40)
const WHITE = [255, 255, 255], RED = [230, 0, 0], BLUE = [0, 0, 230], GREEN = [0, 200, 0]

beforeAll(async () => {
  mkdirSync(join(dir, 'assets/img'), { recursive: true }); mkdirSync(join(dir, 'assets/fonts'), { recursive: true })
  for (const f of INTER) copyFileSync(join(repo, f.src), join(dir, f.src))
  const raw = sharp(px, { raw: { width: W, height: H, channels: 3 } })
  await raw.clone().png().toFile(join(dir, 'assets/img/pic.png'))
  await raw.clone().jpeg({ quality: 95 }).toFile(join(dir, 'assets/img/pic.jpg'))
  await raw.clone().webp({ lossless: true }).toFile(join(dir, 'assets/img/pic.webp'))
  c = compile(production({ size: [500, 140], fonts: INTER, background: '#ffffff', script: wait(1),
    stage: group({},
      image({ id: 'contain', src: 'assets/img/pic.png', x: 20, y: 20, width: 100, height: 100, fit: 'contain' }),
      image({ id: 'cover', src: 'assets/img/pic.jpg', x: 140, y: 20, width: 100, height: 100 }),
      image({ id: 'fill', src: 'assets/img/pic.png', x: 260, y: 20, width: 100, height: 100, fit: 'fill', radius: 16 }),
      { ...Avatar({ id: 'avatar', src: 'assets/img/pic.png', size: 100 }), x: 380, y: 20 }) }), { baseDir: dir })
  pixels = (await sharp(renderPNG(c, 0, dir)).raw().ensureAlpha().toBuffer())
})

describe('image nodes in export', () => {
  it('compiles cleanly and lists its images', () => {
    expect(c.diagnostics).toEqual([])
    expect(c.images).toEqual(['assets/img/pic.png', 'assets/img/pic.jpg'])
  })
  it('contain letterboxes', () => { expect(near(at(70, 26), WHITE)).toBe(true); expect(near(at(30, 70), RED)).toBe(true); expect(near(at(110, 70), BLUE)).toBe(true); expect(near(at(70, 114), WHITE)).toBe(true) })
  it('cover fills and crops to the centre', () => { expect(near(at(145, 70), RED)).toBe(true); expect(near(at(235, 70), BLUE)).toBe(true); expect(near(at(190, 24), GREEN)).toBe(true) })
  it('fill stretches; radius rounds its corners', () => { expect(near(at(266, 70), RED)).toBe(true); expect(near(at(354, 70), BLUE)).toBe(true); expect(near(at(261, 21), WHITE)).toBe(true) })
  it('Avatar is a circle', () => { expect(near(at(384, 24), WHITE)).toBe(true); expect(near(at(476, 116), WHITE)).toBe(true); expect(near(at(400, 70), RED)).toBe(true) })
  it('standalone SVG frames embed the images', () => {
    const svg = renderStandaloneSVG(c, 0, dir)
    expect(svg.match(/href="data:image\/(png|jpeg);base64,/g)?.length).toBe(4)
    expect(svg).not.toContain('assets/img')
  })
})

describe('image validation', () => {
  const one = (src: string, size = true) => compile(production({ size: [200, 200], fonts: INTER, script: wait(1),
    stage: group({}, { type: 'image', id: 'i', src, ...(size && { width: 50, height: 50 }) }) }), { baseDir: dir }).diagnostics.map((d) => d.code)
  it('rejects URLs, absolute paths, .. and other types, like fonts', () => {
    for (const bad of ['https://evil.test/a.png', '/etc/a.png', '../a.png', 'assets/../../a.png', 'assets/a.svg', 'assets/img/pic.webp', 'data:image/png;base64,AAAA', 'C:\\a.png'])
      expect(one(bad)).toContain('image-src')
  })
  it('needs a size; warns when the file is missing', () => {
    expect(one('assets/img/pic.png', false)).toContain('image-size')
    expect(one('assets/img/nope.png')).toEqual(['missing-image'])
  })
})

describe('images in the browser player (published folder)', () => {
  let browser: Browser
  beforeAll(async () => { browser = await chromium.launch() }, 60_000)
  afterAll(() => browser?.close())
  it('publish copies the images; the player shows what export renders', async () => {
    const out = join(dir, 'site'); mkdirSync(out)
    writeFileSync(join(out, 'production.json'), JSON.stringify(c))
    await publish(c, out, dir, { title: 'Images', description: 'test' })
    for (const im of c.images!) expect(existsSync(join(out, im))).toBe(true)
    const page = await browser.newPage({ viewport: { width: 500, height: 300 }, deviceScaleFactor: 1 })
    await page.route('http://i.test/**', (r) => {
      const p = decodeURIComponent(new URL(r.request().url()).pathname)
      if (p === '/') return r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><ui-production src="production.json" assets="./" style="width:500px"></ui-production><script src="player.js"></script>' })
      return existsSync(join(out, p)) ? r.fulfill({ body: readFileSync(join(out, p)) }) : r.fulfill({ status: 404 })
    })
    await page.goto('http://i.test/')
    await page.waitForFunction(() => [...document.querySelectorAll('ui-production')].some((e: any) => e.production) && [...document.fonts].every((f) => f.status === 'loaded'))
    await page.waitForTimeout(500) // image decode → redraw
    const shot = join(dir, 'player.png'), png = join(dir, 'export.png')
    writeFileSync(shot, await page.screenshot({ clip: { x: 0, y: 0, width: 500, height: 140 } }))
    writeFileSync(png, renderPNG(c, c.poster, dir))
    const s = ssim(shot, png)
    console.info(`images SSIM player vs export: ${s}`)
    expect(s).toBeGreaterThan(0.97)
    await page.close()
  }, 120_000)
})
