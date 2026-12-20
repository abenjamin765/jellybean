// Design-tool moments: drag out a box, pull its radius handle, type into a text layer, with selection chrome that
// follows; cursor shapes, including a touch indicator with long-press.
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { radiusHandle, renderSVG } from '../src/render-svg'
import { cursor, group, production, rect, selection, sequence, text, type } from '../src/author'
import { INTER } from '../src/props'
import type { Resolved } from '../src/model'
import design from '../examples/design'

const c = compile(design, { baseDir: '.' })
const cue = (a: string) => c.cues.find((q) => q.action === a)!
const at = (t: number) => evaluate(c, t).values
const find = (id: string, r = c.scene): Resolved | undefined => r.id === id ? r : r.children.map((ch) => find(id, ch)).find(Boolean)
const n = (v: Record<string, unknown>, k: string) => v[k] as number

describe('design tool', () => {
  it('compiles the example cleanly', () => expect(c.diagnostics).toEqual([]))

  it('draw: the box corner stays under the cursor while it grows, from nothing to its laid-out size', () => {
    const d = cue('draw'), box = find('box')!
    let grew = 0
    for (let t = d.t0; t <= d.t1; t += 1000 / 60) {
      const v = at(t)
      if (n(v, 'box:opacity') === 0) continue
      expect(Math.abs(n(v, 'cursor:x') - (box.box.x + n(v, 'box:bw')))).toBeLessThan(0.5)
      expect(Math.abs(n(v, 'cursor:y') - (box.box.y + n(v, 'box:bh')))).toBeLessThan(0.5)
      grew++
    }
    expect(grew).toBeGreaterThan(40)
    expect([n(at(d.t1), 'box:bw'), n(at(d.t1), 'box:bh')]).toEqual([540, 300])
  })

  it('the size label reads the live size', () => {
    const d = cue('draw'), v = evaluate(c, (d.t0 + d.t1) / 2 + 300)
    const svg = renderSVG(c, v)
    expect(svg).toContain(`${Math.round(n(v.values, 'box:bw'))} × ${Math.round(n(v.values, 'box:bh'))}</text>`)
    expect(renderSVG(c, evaluate(c, 0))).not.toContain('×') // nothing drawn yet: no chrome
  })

  it('round: the cursor holds the radius handle while the corners round', () => {
    const r = cue('round')
    const B = find('box')!.box
    for (let t = r.t0 + 450; t <= r.t1; t += 1000 / 60) {
      const v = at(t), radius = n(v, 'box:radius') ?? 0
      if (!(radius > 0)) continue
      const o = radiusHandle(B.w, B.h, radius)
      expect(Math.hypot(n(v, 'cursor:x') - (B.x + o), n(v, 'cursor:y') - (B.y + o))).toBeLessThan(1)
    }
    expect(n(at(r.t1), 'box:radius')).toBe(56)
  })

  it('text chrome hugs the characters typed so far', () => {
    const ty = cue('type'), label = find('words.label')!
    const mid = evaluate(c, (ty.t0 + ty.t1) / 2), chars = Math.round(n(mid.values, 'words.label:chars'))
    expect(chars).toBeGreaterThan(2)
    expect(renderSVG(c, mid)).toContain(`width="${Math.round(label.advances![chars] * 1000) / 1000}" height="${label.box.h}" fill="none"`)
  })

  it('cursor shapes switch at their cue; touch long-press holds the press', () => {
    expect(renderSVG(c, evaluate(c, (cue('draw').t0 + cue('draw').t1) / 2))).toContain('M-10 0H10M0 -10V10')
    const p = compile(production({ size: [390, 844], fonts: INTER, stage: group({}, rect({ id: 'b', x: 100, y: 400, width: 190, height: 60 })),
      script: sequence(cursor.shape('touch'), cursor.click('b', { hold: 600 })) }), { baseDir: '.' })
    const press = p.tracks['cursor:press'].segments
    expect(press[1].t0 - press[0].t1).toBe(600)
    const held = renderSVG(p, evaluate(p, press[0].t1 + 300))
    expect(held.match(/<circle/g)).toHaveLength(2) // fingertip + pulse ripple (on by default for touch)
    expect(held).not.toContain('L18 15 Z') // no arrow
  })

  it('click pulse is opt-in for the arrow', () => {
    const mk = (pulse?: boolean) => compile(production({ size: [400, 400], fonts: INTER, stage: group({}, rect({ id: 'b', x: 100, y: 100, width: 50, height: 50 })), script: cursor.click('b', { pulse }) }), { baseDir: '.' })
    expect(mk().tracks['cursor:pulse']).toBeUndefined()
    const p = mk(true), s = p.tracks['cursor:pulse'].segments[0]
    expect(renderSVG(p, evaluate(p, (s.t0 + s.t1) / 2))).toMatch(/<circle[^>]*stroke="#2f80ed"/)
    expect(renderSVG(p, evaluate(p, s.t1 + 10))).not.toContain('<circle')
  })

  it('a selection of a missing node is an error with a path', () => {
    const bad = compile(production({ size: [100, 100], fonts: INTER, stage: group({}, selection('s', 'nope')), script: sequence() }), { baseDir: '.' })
    expect(bad.diagnostics.map((d) => d.code)).toContain('missing-target')
  })
})
