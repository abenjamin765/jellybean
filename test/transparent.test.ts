// Transparent output: background 'none' leaves alpha in PNG, animated WebP, WebM (VP9 + alpha) and ProRes 4444.
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { assertValid, compile } from '../src/compile'
import { renderAnimation, renderPNG, renderVideo } from '../src/export'
import { group, production, rect, reveal, sequence, wait } from '../src/author'
import { INTER } from '../src/props'

const baseDir = '.'
const c = assertValid(compile(production({ size: [160, 100], fps: 10, fonts: INTER, background: 'none', tail: 0,
  stage: group({ id: 'g' }, rect({ id: 'card', x: 40, y: 25, width: 80, height: 50, radius: 8, fill: '#3366ff' })),
  script: sequence(reveal('card', { duration: 300 }), wait(200)) }), { baseDir }))
const dir = mkdtempSync(join(tmpdir(), 'alpha-'))
/** RGBA of the corner and the centre of a decoded frame */
const probe = async (png: Buffer) => { const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const px = (x: number, y: number) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)]; return { corner: px(2, 2), centre: px(80, 50) } }
/** the last frame of a video, decoded with alpha (the VP9 alpha plane needs libvpx's decoder) */
const lastFrame = (file: string, vp9: boolean) => execFileSync('ffmpeg', ['-loglevel', 'error', ...(vp9 ? ['-c:v', 'libvpx-vp9'] : []), '-sseof', '-0.2', '-i', file, '-frames:v', '1', '-pix_fmt', 'rgba', '-f', 'image2pipe', '-c:v', 'png', '-'])

describe('transparent output', () => {
  it('PNG: clear corners, opaque content', async () => {
    const p = await probe(renderPNG(c, 500, baseDir))
    expect(p.corner[3]).toBe(0)
    expect(p.centre).toEqual([0x33, 0x66, 0xff, 255])
  })
  it('animated WebP keeps alpha', async () => {
    const file = join(dir, 'a.webp')
    await renderAnimation(c, file, baseDir, { format: 'webp', workers: 1 })
    const { data, info } = await sharp(file, { page: 2 }).raw().toBuffer({ resolveWithObject: true })
    expect(info.channels).toBe(4)
    expect(data[(2 * info.width + 2) * 4 + 3]).toBe(0)
  })
  it('WebM VP9 with alpha', async () => {
    const file = join(dir, 'a.webm')
    await renderVideo(c, file, baseDir, { format: 'webm', workers: 1 })
    const p = await probe(lastFrame(file, true))
    expect(p.corner[3]).toBe(0)
    expect(p.centre[3]).toBeGreaterThan(250)
  }, 60_000)
  it('ProRes 4444 .mov with alpha', async () => {
    const file = join(dir, 'a.mov')
    await renderVideo(c, file, baseDir, { format: 'mov', workers: 1 })
    const p = await probe(lastFrame(file, false))
    expect(p.corner[3]).toBe(0)
    expect(p.centre[3]).toBeGreaterThan(250)
  }, 60_000)
})
