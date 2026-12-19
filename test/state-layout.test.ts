// State-driven layout (toward H03): states relayout the prop and the compiler interpolates boxes.
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { boxAt, renderSVG } from '../src/render-svg'
import { index } from '../src/layout'
import { column, cursor, production, sequence, state } from '../src/author'
import { INTER, OrderCard } from '../src/props'
import order from '../examples/order'
import type { Compiled } from '../src/model'

const baseDir = new URL('..', import.meta.url).pathname
const c = assertValid(compile(order, { baseDir }))
const nodes = index(c.scene)
const at = (t: number) => evaluate(c, t)
const box = (id: string, t: number) => boxAt(nodes.get(id)!, at(t).values)
const cue = (action: string, n = 0) => c.cues.filter((q) => q.action === action)[n]
const [expand, fulfil] = [cue('state', 0), cue('state', 1)]
const hash = (cc: Compiled, t: number) => createHash('sha256').update(renderSVG(cc, evaluate(cc, t))).digest('hex')

describe('state-driven layout', () => {
  it('compiles the order story cleanly', () => {
    expect(c.diagnostics).toEqual([])
  })

  it('interpolates the card from compact to expanded size, continuously', () => {
    const before = box('order', expand.t0), after = box('order', expand.t1)
    expect([before.w, after.w]).toEqual([380, 520])
    expect(after.h).toBeGreaterThan(before.h + 150)
    // no jumps: every 60 fps frame across the transition moves the title less than 12 px
    let prev = box('order.summary.meta.title', expand.t0)
    for (let t = expand.t0; t <= expand.t1; t += 1000 / 60) {
      const b = box('order.summary.meta.title', t)
      expect(Math.hypot(b.x - prev.x, b.y - prev.y)).toBeLessThan(12)
      prev = b
    }
  })

  it('seek, forward and reverse playback agree on every frame through both transitions', () => {
    const times = Array.from({ length: Math.floor((c.duration * 60) / 1000) + 1 }, (_, i) => (i * 1000) / 60)
    const roundTrip: Compiled = JSON.parse(JSON.stringify(c))
    const fwd = times.map((t) => hash(c, t))
    expect([...times].reverse().map((t) => hash(c, t)).reverse()).toEqual(fwd)
    expect(times.map((t) => hash(roundTrip, t))).toEqual(fwd)
    // the transition windows really change the picture (not a vacuous comparison)
    expect(new Set(fwd.filter((_, i) => times[i] >= expand.t0 && times[i] <= expand.t1)).size).toBeGreaterThan(20)
  })

  it('the cursor clicks the button where the expanded layout put it', () => {
    const click = cue('click', 1)
    const v = at(click.t1).values
    const b = box('order.detail.fulfill', click.t1)
    expect(v['cursor:x']).toBeCloseTo(b.x + b.w / 2, 2)
    expect(v['cursor:y']).toBeCloseTo(b.y + b.h / 2, 2)
    // …which is not where it sat while hidden
    expect(nodes.get('order.detail.fulfill')!.box.y).not.toBeCloseTo(b.y, 0)
  })

  it('camera fit frames the card at its expanded size', () => {
    const fit = cue('camera', 0)
    const v = at(fit.t1).values, b = box('order', fit.t1)
    expect(v['camera:cx']).toBeCloseTo(b.x + b.w / 2, 2)
    expect(v['camera:cy']).toBeCloseTo(b.y + b.h / 2, 2)
    expect(v['camera:zoom']).toBeCloseTo(Math.min(1.3, 1280 / (b.w + 80), 720 / (b.h + 80)), 3)
  })

  it('hidden parts take no space, fade in with the space they open, and swap content', () => {
    expect(at(expand.t0).values['order.detail:vis']).toBe(0)
    expect(at(expand.t1).values['order.detail:vis']).toBe(1)
    expect(at(fulfil.t1).values['order.detail:vis']).toBe(0)
    const end = renderSVG(c, at(c.duration))
    expect(end).toContain('>Fulfilled</text>')
    expect(end).not.toContain('>Pending</text>')
    expect(end).toContain('Shipped to Maya')
    // the badge resized to fit its new label
    expect(box('order.summary.badge', c.duration).w).not.toBeCloseTo(box('order.summary.badge', 0).w, 0)
  })

  it('warns when a cue targets a part that is hidden at that moment', () => {
    const card = OrderCard({ id: 'o', number: '#1', customer: 'A B', total: '$1', items: [{ name: 'x', price: '$1' }] })
    const r = compile(production({ size: [1280, 720], fonts: INTER, stage: column({ align: 'center', pad: 80 }, card), script: sequence(cursor.click(card.fulfill), state(card, 'expanded')) }), { baseDir })
    expect(r.diagnostics.map((d) => d.code)).toEqual(['hidden-target'])
  })
})
