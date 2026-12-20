// WebGL depth renderer: same compiled state, flat SVG unchanged by depth vocabulary, passes partition the scene,
// projection matches the flat camera at zero orbit, and the headless GL export is deterministic and matches SVG.
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderSVG } from '../src/render-svg'
import { renderPNG } from '../src/export'
import { depthFrame, layerIds, project, unproject } from '../src/depth'
import { openDepth } from '../src/depth-export'
import { camera, column, parallel, production, rect, row, sequence, set, text, wait } from '../src/author'
import { INTER } from '../src/props'

const stage = (z?: number) => column({ pad: 60, gap: 30 },
  text({ id: 'title', text: 'Depth', font: { size: 48, weight: 700 }, z }),
  row({ id: 'cards', gap: 30 }, rect({ id: 'a', width: 300, height: 200, fill: '#6c5cff', radius: 20 }), rect({ id: 'b', width: 300, height: 200, fill: '#fff', radius: 20 })))
const film = (z: number | undefined, script = sequence(wait(500))) => compile(production({ size: [1280, 720], fonts: INTER, tail: 300, stage: stage(z), script }), { baseDir: '.' })

describe('depth vocabulary', () => {
  it('the SVG renderer ignores z and orbit', () => {
    const flat = film(undefined, sequence(wait(500), set('cards.a', 'tx', 0, { duration: 1 }))), deep = film(40, sequence(wait(500), parallel(camera.orbit({ yaw: 20, pitch: 10, duration: 600 }), set('cards.a', 'z', 80, { duration: 600 }))))
    expect(deep.diagnostics).toEqual([])
    for (const t of [0, 300, 800]) expect(renderSVG(deep, evaluate(deep, t))).toBe(renderSVG(flat, evaluate(flat, t)))
  })
  it('camera.orbit writes yaw/pitch; reset brings them back to 0', () => {
    const c = film(undefined, sequence(camera.orbit({ yaw: 30, pitch: -10, duration: 400 }), camera.reset({ duration: 400 })))
    expect(evaluate(c, 400).values['camera:yaw']).toBeCloseTo(30)
    expect(evaluate(c, 400).values['camera:pitch']).toBeCloseTo(-10)
    expect(evaluate(c, 800).values['camera:yaw']).toBeCloseTo(0)
    expect(c.tracks['camera:zoom']).toBeDefined() // reset still resets the flat camera
  })
})

describe('depth frames', () => {
  const c = film(40, sequence(wait(200), set('cards.a', 'z', 80, { duration: 400 })))
  it('layers: authored z and z tracks', () => expect([...layerIds(c)].sort()).toEqual(['cards.a', 'title']))
  it('each node is drawn by exactly one pass', () => {
    const f = depthFrame(c, 600)
    const ids = (svg: string) => [...svg.matchAll(/<g id="([^"]+)"/g)].map((m) => m[1]).filter((id) => ['title', 'cards.a', 'cards.b'].includes(id))
    const drawn = f.planes.map((p) => ids(p.svg).filter((id) => !p.svg.includes(`<g id="${id}"></g>`)))
    expect(drawn.flat().sort()).toEqual(['cards.a', 'cards.b', 'title'])
    expect(f.planes.map((p) => p.z)).toEqual([0, 40, 80]) // back to front
  })
  it('at zero orbit the perspective camera frames what the flat camera frames, at any zoom', () => {
    for (const cam of [{ cx: 640, cy: 360, zoom: 1, yaw: 0, pitch: 0 }, { cx: 500, cy: 300, zoom: 1.7, yaw: 0, pitch: 0 }]) {
      const [sx, sy] = project(cam, [1280, 720], [700, 420, 0])
      expect(sx).toBeCloseTo(640 + (700 - cam.cx) * cam.zoom, 6)
      expect(sy).toBeCloseTo(360 + (420 - cam.cy) * cam.zoom, 6)
    }
    const orbit = { cx: 640, cy: 360, zoom: 1.2, yaw: 25, pitch: 12 }
    const p = project(orbit, [1280, 720], [300, 200, 0])
    const back = unproject(orbit, [1280, 720], p[0], p[1])
    expect(back[0]).toBeCloseTo(300, 6); expect(back[1]).toBeCloseTo(200, 6)
  })
})

describe('headless WebGL export (SwiftShader)', () => {
  const ssim = (a: string, b: string) => +execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${a}" -i "${b}" -lavfi ssim -f null - 2>&1 | grep -o 'All:[0-9.]*' | cut -c5-`], { encoding: 'utf8' })
  it('is deterministic and a flat frame matches the SVG export', async () => {
    const c = film(undefined), d = mkdtempSync(join(tmpdir(), 'depth-'))
    const s = await openDepth(c, '.')
    try {
      const a = await s.rgba(300), b = await s.rgba(300)
      expect(a.equals(b)).toBe(true)
      writeFileSync(join(d, 'gl.png'), await s.png(300)); writeFileSync(join(d, 'svg.png'), renderPNG(c, 300, '.'))
      expect(ssim(join(d, 'gl.png'), join(d, 'svg.png'))).toBeGreaterThan(0.999)
    } finally { await s.close() }
  }, 120_000)
})
