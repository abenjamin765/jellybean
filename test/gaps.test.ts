// Engine gaps found by the director thread: overlapping morphs into one container, cursor visibility,
// camera.fit over several targets.
import { describe, expect, it } from 'vitest'
import { assertValid, compile } from '../src/compile'
import { sample } from '../src/timeline'
import { camera, column, cursor, morph, parallel, production, row, sequence, wait } from '../src/author'
import { renderSVG } from '../src/render-svg'
import type { Cue } from '../src/model'
import { INTER, ShipRow } from '../src/props'
import { boxAt } from '../src/render-svg'
import { index } from '../src/layout'
import { evaluate } from '../src/timeline'

const baseDir = new URL('..', import.meta.url).pathname
const lists = (hidden: boolean) => row({ gap: 40, pad: 40 },
  column({ id: 'src', width: 300, gap: 10 }, ShipRow({ id: 'a1', number: '#1', sub: 'one' }), ShipRow({ id: 'a2', number: '#2', sub: 'two' })),
  column({ id: 'list', width: 300, gap: 10 }, ShipRow({ id: 'b1', number: '#1', sub: 'one', hidden }), ShipRow({ id: 'b2', number: '#2', sub: 'two', hidden }), ShipRow({ id: 'old', number: '#0', sub: 'old' })))

describe('overlapping morphs into one container', () => {
  const c = assertValid(compile(production({ size: [800, 300], fonts: INTER, stage: lists(true),
    // the second arrival opens a slot above the first one while it is still flying
    script: parallel(morph('a1', 'b2'), sequence(wait(300), morph('a2', 'b1'))) }), { baseDir }))
  const at = (t: number, id: string) => boxAt(index(c.scene).get(id)!, evaluate(c, t).values)
  it('compile without conflicts and settle into the layout with both rows present', () => {
    const end = assertValid(compile(production({ size: [800, 300], fonts: INTER, stage: lists(false), script: wait(0) }), { baseDir }))
    for (const id of ['list.b1', 'list.b2', 'list.old']) expect(at(c.duration, id)).toEqual(index(end.scene).get(id)!.box)
  })
  it('each flying surface lands on its destination, which moved while it flew', () => {
    expect(at(900, 'src.a1')).toEqual(at(900, 'list.b2'))
    expect(at(1200, 'src.a2')).toEqual(at(1200, 'list.b1'))
  })
  it('nothing jumps: every box track is continuous when a move is taken over', () => {
    let worst = 0
    for (const [key, tr] of Object.entries(c.tracks)) {
      if (!/:(bx|by|bw|bh)$/.test(key)) continue
      // a morph places its destination parts at t0 by a step; skip those instants
      const steps = new Set(tr.segments.filter((s) => s.t0 === s.t1).map((s) => s.t0))
      for (let t = 1; t <= c.duration; t++) if (!steps.has(t)) worst = Math.max(worst, Math.abs((sample(tr, t) as number) - (sample(tr, t - 1) as number)))
    }
    expect(worst).toBeLessThan(4)
  })
})

describe('cursor visibility', () => {
  const s = (script: Cue) => production({ size: [400, 200], fonts: INTER, stage: column({ pad: 40 }, ShipRow({ id: 'a', number: '#1', sub: 'one' })), script })
  it('cursor.hide / cursor.show fade the actor, in evaluate and in rendered frames', () => {
    const c = assertValid(compile(s(sequence(cursor.hide({ duration: 0 }), cursor.move('a'), cursor.show(), cursor.click('a'), cursor.hide({ duration: 400 }))), { baseDir }))
    const op = (t: number) => evaluate(c, t).values['cursor:opacity']
    expect(op(0)).toBe(0)
    const shown = c.cues.find((q) => q.action === 'cursor' && q.t0 > 0)!
    expect(op((shown.t0 + shown.t1) / 2)).toBeGreaterThan(0)
    expect(op((shown.t0 + shown.t1) / 2)).toBeLessThan(1)
    expect(op(shown.t1)).toBe(1)
    expect(op(c.duration)).toBe(0)
    expect(renderSVG(c, evaluate(c, 0))).not.toContain('id="cursor"')
    expect(renderSVG(c, evaluate(c, shown.t1))).toContain('id="cursor"')
    expect(c.diagnostics).toEqual([])
  })
  it('warns when a hidden cursor clicks', () => {
    const c = compile(s(sequence(cursor.hide(), cursor.click('a'))), { baseDir })
    expect(c.diagnostics.map((d) => d.code)).toEqual(['hidden-cursor'])
  })
})

describe('camera.fit over several targets', () => {
  const W = 1000, H = 600
  const stage = () => row({ gap: 300, pad: 60, align: 'start' },
    column({ id: 'left', width: 200 }, ShipRow({ id: 'a', number: '#1', sub: 'one' })),
    column({ id: 'right', width: 200, gap: 10 }, ShipRow({ id: 'b', number: '#2', sub: 'two' }), ShipRow({ id: 'c', number: '#3', sub: 'three', hidden: true })))
  const cam = (c: ReturnType<typeof compile>, t: number) => { const v = evaluate(c, t).values; return { cx: v['camera:cx'] as number, cy: v['camera:cy'] as number, zoom: v['camera:zoom'] as number } }
  const union = (c: ReturnType<typeof compile>, t: number, ids: string[]) => {
    const bs = ids.map((id) => at(c, t, id))
    const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y)), x1 = Math.max(...bs.map((b) => b.x + b.w)), y1 = Math.max(...bs.map((b) => b.y + b.h))
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, zoom: Math.min(2, W / (x1 - x0 + 80), H / (y1 - y0 + 80)) }
  }
  const at = (c: ReturnType<typeof compile>, t: number, suffix: string) => { const [, n] = [...index(c.scene)].find(([id]) => id === suffix || id.endsWith(`.${suffix}`))!; return boxAt(n, evaluate(c, t).values) }
  it('frames the union of the targets', () => {
    const c = assertValid(compile(production({ size: [W, H], fonts: INTER, stage: stage(), script: camera.fit(['a', 'b'], { pad: 40 }) }), { baseDir }))
    const got = cam(c, c.duration), want = union(c, c.duration, ['a', 'b'])
    for (const k of ['cx', 'cy', 'zoom'] as const) expect(got[k]).toBeCloseTo(want[k], 2)
    expect(c.cues[0].target).toBe('a, b')
  })
  it('keeps framing them as layout changes, until the next camera cue', () => {
    // a third row appears in the right column after the camera has landed: the union grows, the camera follows
    const c = assertValid(compile(production({ size: [W, H], fonts: INTER, stage: stage(), script: sequence(camera.fit(['left', 'right'], { pad: 40 }), wait(200), morph('a', 'c'), wait(500)) }), { baseDir }))
    const t = c.duration - 1
    const want = union(c, t, ['left', 'right'])
    for (const k of ['cx', 'cy', 'zoom'] as const) expect(cam(c, t)[k]).toBeCloseTo(want[k], 2)
    expect(cam(c, t).cy).not.toBeCloseTo(cam(c, 1100).cy, 0)
    const reset = assertValid(compile(production({ size: [W, H], fonts: INTER, stage: stage(), script: sequence(camera.fit(['a', 'right']), camera.reset(), morph('a', 'c')) }), { baseDir }))
    expect(cam(reset, reset.duration)).toEqual({ cx: W / 2, cy: H / 2, zoom: 1 })
    // a target that morphs away stops counting: only b remains framed
    const gone = assertValid(compile(production({ size: [W, H], fonts: INTER, stage: stage(), script: sequence(camera.fit(['a', 'b'], { pad: 40 }), morph('a', 'c')) }), { baseDir }))
    expect(cam(gone, gone.duration).cx).toBeCloseTo(union(gone, gone.duration, ['b']).cx, 2)
  })
  it('a new camera cue hands off from the previous fit\'s tracking, even at the same instant as a relayout', () => {
    // director thread: fit(a) is tracking; at t a relayout re-frames it while a new fit starts at the same t
    for (const order of ['state-first', 'fit-first', 'short-fit'] as const) {
      const step = order === 'state-first' ? [morph('a', 'c'), camera.fit('right', { pad: 40 })]
        : order === 'short-fit' ? [morph('a', 'c'), camera.fit('right', { pad: 40, duration: 300 })] // ends before the relayout does
        : [camera.fit('right', { pad: 40 }), morph('a', 'c')]
      const c = compile(production({ size: [W, H], fonts: INTER, stage: stage(), script: sequence(camera.fit(['left', 'right'], { pad: 40 }), parallel(...step), wait(300)) }), { baseDir })
      expect(c.diagnostics, order).toEqual([])
      const want = union(c, c.duration, ['right'])
      for (const k of ['cx', 'cy', 'zoom'] as const) expect(cam(c, c.duration)[k], `${order} ${k}`).toBeCloseTo(want[k], 2)
      // no jump at the hand-off
      const t0 = c.cues.find((q) => q.action === 'camera' && q.target === 'right')!.t0
      for (const k of ['cx', 'cy', 'zoom'] as const) expect(Math.abs(cam(c, t0 + 1)[k] - cam(c, t0 - 1)[k]), `${order} ${k}`).toBeLessThan(k === 'zoom' ? 0.01 : 2)
      expect(JSON.stringify(compile(production({ size: [W, H], fonts: INTER, stage: stage(), script: sequence(camera.fit(['left', 'right'], { pad: 40 }), parallel(...step), wait(300)) }), { baseDir }))).toBe(JSON.stringify(c))
    }
  })
  it('still rejects two camera cues fighting', () => {
    const c = compile(production({ size: [W, H], fonts: INTER, stage: stage(), script: parallel(camera.fit('a'), camera.fit('b')) }), { baseDir })
    expect(c.diagnostics.map((d) => d.code)).toContain('conflict')
  })
})
