// Masked collapse and shared-element morphs (H03 "Follow the object").
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { boxAt, renderSVG } from '../src/render-svg'
import { index } from '../src/layout'
import follow from '../examples/follow'
import type { Compiled, Resolved, Value } from '../src/model'

const baseDir = new URL('..', import.meta.url).pathname
const c = assertValid(compile(follow, { baseDir }))
const nodes = index(c.scene)
const parent = new Map<string, Resolved>()
for (const n of nodes.values()) for (const ch of n.children) parent.set(ch.id, n)
const vals = (t: number) => evaluate(c, t).values
const box = (id: string, v: Record<string, Value>) => boxAt(nodes.get(id)!, v)
const cues = (action: string) => c.cues.filter((q) => q.action === action)
const frames = (t0: number, t1: number) => { const out: number[] = []; for (let t = t0; t <= t1; t += 1000 / 60) out.push(t); return out }
const num = (v: Record<string, Value>, k: string, d: number) => (typeof v[k] === 'number' ? (v[k] as number) : d)
/** Opacity a node actually shows with, multiplied down from (but excluding) `root`. */
const shown = (id: string, root: string, v: Record<string, Value>) => {
  let o = 1
  for (let n: Resolved | undefined = nodes.get(id); n && n.id !== root; n = parent.get(n.id))
    o *= num(v, `${n.id}:opacity`, n.opacity ?? 1) * num(v, `${n.id}:vis`, n.hidden ? 0 : 1) * (n.id === id ? 1 : num(v, `${n.id}:co`, 1))
  return o
}
const card = 'desk.board.todo.card'
const [expand, fulfil] = cues('state')
const drag = cues('drag')[0], morph2 = cues('morph')[0]

describe('masked collapse', () => {
  /** How far the container's bottom edge runs past the lowest content you can see in it (minus its padding). */
  const excess = (t: number) => {
    const v = vals(t), cb = box(card, v)
    let low = cb.y
    for (const [id] of nodes) if (id.startsWith(`${card}.`) && shown(id, card, v) > 0.05) low = Math.max(low, Math.min(box(id, v).y + box(id, v).h, cb.y + cb.h))
    return cb.y + cb.h - 16 - low
  }
  it('the card never extends past its visible content while it collapses', () => {
    const worst = Math.max(...frames(fulfil.t0, fulfil.t1 + 100).map(excess))
    console.info(`collapse: worst excess ${worst.toFixed(2)} px over ${frames(fulfil.t0, fulfil.t1).length} frames`)
    expect(worst).toBeLessThan(0.5)
  })
  it('…nor while it expands', () => {
    expect(Math.max(...frames(expand.t0, expand.t1 + 100).map(excess))).toBeLessThan(0.5)
  })
})

describe('shared-element morphs', () => {
  it('compiles the follow-the-object production cleanly', () => {
    expect(c.diagnostics).toEqual([])
    expect(c.cues.map((q) => q.action)).toEqual(['reveal', 'reveal', 'reveal', 'camera', 'click', 'state', 'click', 'state', 'drag', 'camera', 'morph', 'camera'])
  })

  it('seek, forward, reverse and JSON reload agree on every frame', () => {
    const times = frames(0, c.duration)
    const h = (cc: Compiled, t: number) => createHash('sha256').update(renderSVG(cc, evaluate(cc, t))).digest('hex')
    const fwd = times.map((t) => h(c, t))
    const reload: Compiled = JSON.parse(JSON.stringify(c))
    expect([...times].reverse().map((t) => h(c, t)).reverse()).toEqual(fwd)
    expect(times.map((t) => h(reload, t))).toEqual(fwd)
    const order = times.map((_, i) => i).sort((a, b) => ((a * 7919) % times.length) - ((b * 7919) % times.length))
    const seek: string[] = []
    for (const i of order) seek[i] = h(reload, times[i])
    expect(seek).toEqual(fwd)
  })

  // the drag lands when the press releases; the morph is the 1100 ms before that
  const land = drag.t1 - 130, start = land - 1100
  it('the surface starts as the card and lands as the row, with no jumps between', () => {
    const row = 'desk.board.done.list.r4821'
    const atStart = vals(start)
    expect(box(card, atStart)).toEqual(box(card, vals(start - 1)))
    let prev = box(card, atStart)
    for (const t of frames(start, land)) {
      const b = box(card, vals(t))
      expect(Math.hypot(b.x - prev.x, b.y - prev.y) + Math.abs(b.w - prev.w) + Math.abs(b.h - prev.h)).toBeLessThan(40)
      prev = b
    }
    const end = vals(land)
    expect(box(card, end)).toEqual(box(row, end))
    // handover: the card is gone, the row is fully itself
    expect([end[`${card}:vis`], end[`${row}:vis`], end[`${row}:so`], end[`${row}:co`], end[`${row}:cs`], end[`${row}:ctx`]]).toEqual([0, 1, 1, 1, 1, 0])
  })

  it('the cursor carries the object: it stays on the morphing surface every frame', () => {
    for (const t of frames(start, land)) {
      const v = vals(t), b = box(card, v)
      expect(Math.abs((v['cursor:x'] as number) - (b.x + b.w / 2))).toBeLessThan(0.5)
      expect(Math.abs((v['cursor:y'] as number) - (b.y + b.h / 2))).toBeLessThan(0.5)
    }
  })

  it('the camera keeps the object in frame as it crosses to the second device', () => {
    const row = 'desk.board.done.list.r4821'
    for (const t of frames(morph2.t0, morph2.t1)) {
      const v = vals(t), b = box(row, v)
      const z = v['camera:zoom'] as number, cx = v['camera:cx'] as number, cy = v['camera:cy'] as number
      const sx = (b.x - cx) * z + 640, sy = (b.y - cy) * z + 360
      expect(sx).toBeGreaterThan(-1)
      expect(sx + b.w * z).toBeLessThan(1281)
      expect(sy).toBeGreaterThan(-1)
      expect(sy + b.h * z).toBeLessThan(721)
    }
    const end = vals(morph2.t1), notice = box('phone.screen.n4821', end), phone = box('phone', end)
    expect(end['camera:cx']).toBeCloseTo(phone.x + phone.w / 2, 2)
    expect(box(row, end)).toEqual(notice)
  })

  it('things in flight are drawn above the scene (over the phone they fly into)', () => {
    const svg = renderSVG(c, evaluate(c, (morph2.t0 + morph2.t1) / 2))
    expect(svg.indexOf('id="desk.board.done.list.r4821"')).toBeGreaterThan(svg.indexOf('id="phone"'))
    const after = renderSVG(c, evaluate(c, morph2.t1 + 50))
    expect(after.indexOf('id="desk.board.done.list.r4821"')).toBe(-1) // handed over to the notification
  })
})
