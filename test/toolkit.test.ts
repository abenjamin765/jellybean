// The engine list left open by the Little Moments retrospectives: beat grid, cursors, blend, centred resizes, solids,
// raised aim, and the two checks (morph sources, what popped).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import { describe, expect, it } from 'vitest'
import { at, camera, column, cursor, grid, group, morph, parallel, path, production, rect, set, sound, state, wait, sequence } from '../src/author'
import { compile } from '../src/compile'
import { depthFrame, outside, project, unproject } from '../src/depth'
import { openDepth } from '../src/depth-export'
import { blame, jank, renderMP4 } from '../src/export'
import { flatten, pathLength } from '../src/pathlen'
import { INTER } from '../src/props'
import { renderSVG } from '../src/render-svg'
import { evaluate } from '../src/timeline'
import type { Node, Source } from '../src/model'
import { validateCompiled, validateSource } from '../src/validate'

type Opts = Partial<Parameters<typeof production>[0]>
const src = (script: Source['script'], stage: Node, o: Opts = {}) => production({ size: [400, 300], fps: 30, fonts: INTER, tail: 200, stage, script, ...o })
const film = (script: Source['script'], stage: Node, o: Opts = {}) => compile(src(script, stage, o), { baseDir: '.' })
const box = (o: Partial<Node> = {}) => rect({ id: 'r', x: 100, y: 100, width: 40, height: 20, fill: '#808080', ...o })
const one = (o: Partial<Node> = {}) => group({ id: 'g' }, box(o))
const codes = (c: { diagnostics: { code: string }[] }) => c.diagnostics.map((d) => d.code)
const pixel = (svg: string, x: number, y: number) => { const r = new Resvg(svg).render(); return [...r.pixels.subarray((y * r.width + x) * 4, (y * r.width + x) * 4 + 3)] }

describe('beat grid', () => {
  it('times come from beat 0, so they never drift, and a length never runs past the beat it leads to', () => {
    const b = grid(140, { from: 250, perBar: 3 })
    expect(b(140)).toBe(60250)
    expect(b.bar(2, 1)).toBe(b(7))
    for (let k = 0; k < 300; k++) for (const n of [0.25, 0.5, 1, 3]) { const end = b(k) + b.len(n); expect(end).toBeLessThanOrEqual(b(k + n)); expect(b(k + n) - end).toBeLessThanOrEqual(1) }
    expect(() => grid(0)).toThrow(/bpm/)
  })
  it('a picture and a sound on the same beat land together; every() stops before its end, and back-to-back moves do not collide', () => {
    const b = grid(140)
    const c = film(parallel(b.every(2, 6, 1, (n, k) => parallel(set('r', 'tx', 10 * (k + 1), { duration: b.len(1) }), sound('tick')))), one())
    expect(c.diagnostics).toEqual([])
    const starts = c.tracks['r:tx'].segments.map((s) => s.t0)
    expect(starts).toEqual([2, 3, 4, 5].map(b))
    expect(c.audio!.map((a) => a.t)).toEqual(starts)
    expect((b.every(0, 1, 0.1, () => wait(0)) as { par: unknown[] }).par).toHaveLength(10) // no float straggler
  })
})

describe('depth layers out of the picture', () => {
  it('are left out; ones that reach into it, even only by their height, are not', () => {
    const cam = { cx: 200, cy: 150, zoom: 1, yaw: 0, pitch: 0 }, size: [number, number] = [400, 300]
    expect(outside(cam, size, [420, 10, 50, 50], 0)).toBe(true)
    expect(outside(cam, size, [390, 10, 50, 50], 0)).toBe(false)
    expect(outside(cam, size, [-100, -100, 600, 500], 0)).toBe(false) // bigger than the picture
    const low = { ...cam, pitch: -40 }, y = unproject(low, size, 200, 300)[1] + 10 // just below the bottom edge
    expect(outside(low, size, [180, y, 40, 40], 0)).toBe(true)
    expect(outside(low, size, [180, y, 40, 40], 120)).toBe(false)
  })
})

describe('named cursors', () => {
  const cursors = { mika: { color: '#12a594', start: [20, 20] as [number, number], ease: 'linear' as const }, ren: { color: '#d43f8d', start: [300, 200] as [number, number] } }
  it('are hidden until shown', () => {
    const c = film(at(500, cursor.show({ who: 'mika', duration: 200 })), one(), { cursors })
    expect(evaluate(c, 400).values['cursor.mika:opacity']).toBe(0)
    expect(evaluate(c, 800).values['cursor.mika:opacity']).toBe(1)
  })
  it('hold on like the main cursor does, each on its own thing, and are let go where it ended', () => {
    const two = group({ id: 'g' }, box(), rect({ id: 's', x: 10, y: 200, width: 40, height: 20, fill: '#000' }))
    const c = film(parallel(cursor.move('r', { who: 'mika', duration: 300 }), cursor.move('s', { who: 'ren', duration: 300 }),
      at(400, cursor.hold('r', 1000, { who: 'mika' }), cursor.hold('s', 1000, { who: 'ren' }), set('r', 'tx', 90, { duration: 1000 }), set('s', 'ty', -70, { duration: 1000, ease: 'out' })), at(1500, cursor.move('s', { who: 'mika', duration: 200 }))), two, { cursors })
    expect(c.diagnostics).toEqual([])
    for (const t of [400, 650, 900, 1300]) {
      const v = evaluate(c, t).values
      expect(v['cursor.mika:x']).toBeCloseTo(120 + (v['r:tx'] as number), 3)
      expect(v['cursor.ren:y']).toBeCloseTo(210 + (v['s:ty'] as number), 3)
    }
    expect(evaluate(c, 1450).values['cursor.mika:x']).toBeCloseTo(210, 3)
    expect(evaluate(c, 1700).values['cursor.mika:y']).toBeCloseTo(140, 3)
    expect(validateCompiled(JSON.parse(JSON.stringify(c)))).toEqual([])
  })
  it('move with their own ease', () => {
    const c = film(cursor.move('r', { who: 'mika', duration: 1000 }), one(), { cursors })
    expect(evaluate(c, 250).values['cursor.mika:x']).toBeCloseTo(20 + 100 / 4, 1)
    expect(evaluate(c, 250).values['cursor.mika:y']).toBeCloseTo(20 + 90 / 4, 1)
  })
  it('are drawn in depth films, on the layer under them; one that never moved stands at its own start', () => {
    const c = film(parallel(cursor.show({ who: 'mika', duration: 0 }), cursor.show({ who: 'ren', duration: 0 }), cursor.move('r', { who: 'mika', duration: 300 }), set('camera', 'yaw', 30)), one({ z: 80 }), { cursors })
    const f = depthFrame(c, 400)
    expect(f.hud).toContain('>mika<'); expect(f.hud).toContain('>ren<')
    const [x, y] = project(f.camera, [400, 300], [120, 110, 80]), [rx, ry] = project(f.camera, [400, 300], [300, 200, 0])
    const n = (v: number) => String(Math.round(v * 1000) / 1000)
    expect(f.hud).toContain(`translate(${n(x)} ${n(y)})`)
    expect(f.hud).toContain(`translate(${n(rx)} ${n(ry)})`)
    expect(renderSVG(c, evaluate(c, 400))).toContain('translate(300 200)')
  })
})

describe('blend', () => {
  it('screen adds light and multiply takes it away', () => {
    const px = (blend?: Node['blend']) => { const c = film(wait(100), group({ id: 'g' }, rect({ id: 'back', x: 0, y: 0, width: 400, height: 300, fill: '#804020' }), box({ blend }))); return pixel(renderSVG(c, evaluate(c, 0)), 120, 110) }
    expect(px()).toEqual([128, 128, 128])
    expect(px('screen')).toEqual([192, 160, 144])
    expect(px('multiply')).toEqual([64, 32, 16])
  })
})

describe('centre-anchored resizes', () => {
  const centre = (c: ReturnType<typeof film>, t: number) => { const v = evaluate(c, t).values, g = (k: string, d: number) => (v[`r:${k}`] as number) ?? d; return [g('bx', 100) + g('bw', 40) / 2, g('by', 100) + g('bh', 20) / 2] }
  it('set({ anchor }) keeps the centre through the move, from wherever the box is, and again on the way back', () => {
    const o = { duration: 500, anchor: 'center' as const, ease: 'out' as const }
    const c = film(sequence(parallel(set('r', 'width', 140, o), set('r', 'height', 80, o)), wait(100), set('r', 'width', 60, o)), one())
    expect(c.diagnostics).toEqual([])
    for (const t of [0, 100, 300, 500, 700, 1100]) { const [x, y] = centre(c, t); expect(x).toBeCloseTo(120, 2); expect(y).toBeCloseTo(110, 2) }
    expect(evaluate(c, 1100).values['r:bx']).toBeCloseTo(90)
    expect(codes(film(set('r', 'opacity', 0, { anchor: 'center' }), one()))).toContain('set-anchor')
  })
  it('a state can grow a node from its centre', () => {
    const c = film(state('r', 'big', { duration: 400 }), one({ states: { big: { '': { width: 200, height: 100, anchor: 'center' } } } }))
    expect(c.diagnostics).toEqual([])
    for (const t of [0, 150, 400]) { const [x, y] = centre(c, t); expect(x).toBeCloseTo(120, 2); expect(y).toBeCloseTo(110, 2) }
    expect(codes(film(state('r', 'big'), one({ states: { big: { '': { fill: '#000000', anchor: 'center' } } } })))).toContain('set-anchor')
  })
})

describe('solids and a raised aim', () => {
  it('flatten: arcs are followed (a circle of two arcs), and lengths match', () => {
    const d = 'M0 50A50 50 0 0 1 100 50A50 50 0 0 1 0 50Z'
    expect(pathLength(d)).toBeCloseTo(Math.PI * 100, 0)
    for (const [x, y] of flatten(d).subs[0]) expect(Math.hypot(x - 50, y - 50)).toBeCloseTo(50, 3)
  })
  it('an extruded rect is a shadow on its base, four walls facing out, and a face; it stands on the page', () => {
    const c = film(wait(100), one({ extrude: 60 })), f = depthFrame(c, 0)
    expect(f.planes.map((p) => p.z)).toEqual([0, 0, 60]) // page, shadow, face
    const w = f.planes[2].walls!
    expect(w.pos).toHaveLength(4 * 6 * 3)
    expect([...new Set(w.pos.filter((_, i) => i % 3 === 2))].sort((a, b) => a - b)).toEqual([0, 60])
    for (let i = 0; i < w.pos.length; i += 9) { // each triangle's normal (y up) points away from the centre
      const [a, b, d] = [0, 3, 6].map((k) => [w.pos[i + k] - 120, -(w.pos[i + k + 1] - 110), w.pos[i + k + 2]])
      const e = b.map((v, k) => v - a[k]), g = d.map((v, k) => v - a[k]), nx = e[1] * g[2] - e[2] * g[1], ny = e[2] * g[0] - e[0] * g[2]
      expect(nx * (a[0] + b[0] + d[0]) + ny * (a[1] + b[1] + d[1])).toBeGreaterThan(0)
    }
    expect(renderSVG(c, evaluate(c, 0))).toBe(renderSVG(film(wait(100), one()), evaluate(film(wait(100), one()), 0))) // flat: just the face
  })
  it('walls follow the node (lift, scale, turn, group moves) and wind right either way round', () => {
    const tri = (d: string) => group({ id: 'g' }, path({ id: 'r', x: 100, y: 100, width: 40, height: 40, d, fill: '#f00', z: 100, extrude: 30 }))
    const a = depthFrame(film(wait(10), tri('M0 0L40 0L40 40Z')), 0).planes[2].walls!, b = depthFrame(film(wait(10), tri('M0 0L40 40L40 0Z')), 0).planes[2].walls!
    const tris = (w: typeof a) => Array.from({ length: w.rgb.length / 9 }, (_, i) => w.rgb.slice(9 * i, 9 * i + 1)[0].toFixed(4)).sort()
    expect(tris(a)).toEqual(tris(b))
    expect(Math.min(...a.pos.filter((_, i) => i % 3 === 2))).toBe(70)
    const c = film(parallel(set('r', 'scale', 2), set('g2', 'tx', 50)), group({ id: 'g' }, group({ id: 'g2' }, box({ extrude: 10 }))))
    const xs = depthFrame(c, 50).planes[2].walls!.pos.filter((_, i) => i % 3 === 0)
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([130, 210])
  })
  it('only a rect or a path can be extruded', () => expect(codes(film(wait(10), group({ id: 'g' }, group({ id: 'x', extrude: 10 }))))).toContain('extrude-type'))
  it('camera.fit({ raised }) keeps a raised target centred while the camera orbits; a reset aims at the page again', () => {
    const lift = (raised: boolean) => film(sequence(parallel(camera.fit('r', { raised, yaw: 35, pitch: -20, duration: 500 }), set('r', 'z', 120, { duration: 400 })), wait(100), camera.reset({ duration: 300 })), one({ z: 0 }))
    const c = lift(true), at0 = (q: typeof c, t: number) => project(depthFrame(q, t).camera, [400, 300], [120, 110, 120])
    expect(c.diagnostics).toEqual([])
    expect(at0(c, 550)[0]).toBeCloseTo(200, 1); expect(at0(c, 550)[1]).toBeCloseTo(150, 1)
    expect(Math.abs(at0(lift(false), 550)[0] - 200)).toBeGreaterThan(50)
    expect(evaluate(c, 950).values['camera:z']).toBe(0)
  })
  it('GL: a near solid hides a taller one behind it, whichever is drawn first; a screen layer brightens what is under it', async () => {
    const c = film(set('camera', 'pitch', -50), group({ id: 'g' }, rect({ id: 'tall', x: 150, y: 60, width: 100, height: 50, fill: '#ff0000', extrude: 100, side: '#ff0000' }), rect({ id: 'low', x: 150, y: 130, width: 100, height: 50, fill: '#0000ff', extrude: 70, side: '#0000ff' }),
      rect({ id: 'glow', x: 0, y: 220, width: 60, height: 40, fill: '#808080', z: 1, blend: 'screen' })), { background: '#404040' })
    const s = await openDepth(c, '.')
    try {
      const px = await s.rgba(50), cam = depthFrame(c, 50).camera
      const look = (p: [number, number, number]) => { const [x, y] = project(cam, [400, 300], p).map(Math.round); return [...px.subarray((y * 400 + x) * 4, (y * 400 + x) * 4 + 3)] }
      expect(look([200, 155, 70])[2]).toBeGreaterThan(200) // the low roof, in front of the tall one's wall
      expect(look([200, 155, 70])[0]).toBeLessThan(30)
      expect(look([200, 110, 95])[0]).toBeGreaterThan(150) // the tall one's front wall, above it
      expect(look([30, 240, 1])[0]).toBeGreaterThan(155)
    } finally { await s.close() }
  }, 60_000)
})

describe('checks', () => {
  const stage = group({ id: 'g' }, column({ id: 'a', x: 0, y: 0 }, rect({ id: 'in', width: 50, height: 50, fill: '#f00' })), column({ id: 'b', x: 200, y: 0, hidden: true }, rect({ id: 'in', width: 50, height: 50, fill: '#f00' })))
  const warn = (...cs: Parameters<typeof parallel>) => film(parallel(at(300, morph('a', 'b', { duration: 600 })), ...cs), stage).diagnostics.filter((d) => d.code === 'morph-source')
  it("warns when a cue animates a morph's source while the morph runs, and says where to aim", () => {
    const w = warn(at(400, set('a.in', 'rotate', 8, { duration: 200 })))
    expect(w).toHaveLength(1)
    expect(w[0]).toMatchObject({ level: 'warning', path: 'script.par[1].seq[1]' })
    expect(w[0].message).toMatch(/"a\.in" is animated at 400 ms .*aim the cue there/)
  })
  it('stays quiet before and after it, for the destination, and for a click that set it off', () => {
    expect(warn(at(0, set('a', 'tx', 8, { duration: 200 })), at(950, set('a', 'opacity', 0)), at(400, set('b.in', 'rotate', 8, { duration: 200 })))).toEqual([])
    expect(film(sequence(cursor.click('a'), morph('a', 'b')), stage).diagnostics.map((d) => d.code)).not.toContain('morph-source')
  })
  const busy = group({ id: 'g' }, rect({ id: 'mover', x: 0, y: 0, width: 60, height: 60, fill: '#112233' }), rect({ id: 'popper', x: 100, y: 100, width: 200, height: 150, fill: '#ffffff' }), rect({ id: 'ghost', width: 400, height: 300, fill: '#f00', opacity: 0 }))
  const c = film(parallel(set('mover', 'tx', 200, { duration: 2000, ease: 'linear' }), at(1000, set('popper', 'fill', '#101010'), set('ghost', 'fill', '#00ff00')), wait(2000)), busy)
  it('blame names the node that jumped, not the ones that were moving anyway or cannot be seen', () => {
    expect(blame(c, 30)).toEqual([{ id: 'popper', prop: 'fill', cue: expect.stringMatching(/^set at 1000 ms/) }])
    expect(blame(c, 20)).toEqual([])
  })
  it('the jank report carries the names', async () => {
    const f = join(mkdtempSync(join(tmpdir(), 'jank-')), 'v.mp4')
    await renderMP4(c, f, '.', { workers: 2 })
    const j = jank(f, c)
    expect(j.map((x) => x.t)).toEqual([1])
    expect(j[0].nodes!.map((n) => n.id)).toEqual(['popper'])
  }, 60_000)
  it('the example compiles clean and validates as portable JSON', async () => {
    const s = JSON.parse(JSON.stringify((await import('../examples/toolkit')).default))
    expect(validateSource(s)).toEqual([])
    expect(compile(s, { baseDir: '.' }).diagnostics).toEqual([])
  })
})
