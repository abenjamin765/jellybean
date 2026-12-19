// Engine gaps found by the director thread: overlapping morphs into one container, cursor visibility,
// camera.fit over several targets.
import { describe, expect, it } from 'vitest'
import { assertValid, compile } from '../src/compile'
import { sample } from '../src/timeline'
import { column, cursor, morph, parallel, production, row, sequence, wait } from '../src/author'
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
