// Layout variants: one film, other frame sizes. Same script; node changes by address; cues re-aim by themselves.
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { boxAt } from '../src/render-svg'
import { index } from '../src/layout'
import { camera, column, production, rect, text, wait } from '../src/author'
import { INTER } from '../src/props'
import walkthrough from '../examples/ref-walkthrough'

const baseDir = new URL('..', import.meta.url).pathname
const find = (c: ReturnType<typeof compile>, id: string) => [...index(c.scene).values()].find((n) => n.id === id)!

describe('layout variants', () => {
  const land = compile(walkthrough, { baseDir }), port = compile(walkthrough, { baseDir, layout: 'portrait' })
  it('the walkthrough compiles cleanly in both, with the same cues', () => {
    expect(land.diagnostics).toEqual([]); expect(port.diagnostics).toEqual([])
    expect(port.size).toEqual([1080, 1920]); expect(port.layout).toBe('portrait')
    expect(port.cues.map((q) => `${q.action} ${q.target ?? ''}`)).toEqual(land.cues.map((q) => `${q.action} ${q.target ?? ''}`))
  })
  it('node changes apply by address: positions, sizes, re-measured text', () => {
    expect(find(port, 'guide').box).toMatchObject({ x: 90, y: 1180, w: 900 })
    expect(find(port, 'world.app').box.w).toBe(960)
    expect(find(port, 'guide.card.title').box.h).toBeCloseTo(30 * 1.3, 3)
  })
  it('the camera fit framing the form lands inside the app half (area: a node), in either layout', () => {
    for (const c of [land, port]) {
      const typing = c.cues.find((q) => q.action === 'type')!
      const v = evaluate(c, typing.t0).values
      const form = boxAt(find(c, 'world.app.main.team.form'), v), world = find(c, 'world').box
      const z = v['camera:zoom'] as number, cx = v['camera:cx'] as number, cy = v['camera:cy'] as number
      const [W, H] = c.size, sx = (x: number) => (x - cx) * z + W / 2, sy = (y: number) => (y - cy) * z + H / 2
      expect(sx(form.x)).toBeGreaterThanOrEqual(world.x - 0.5); expect(sx(form.x + form.w)).toBeLessThanOrEqual(world.x + world.w + 0.5)
      expect(sy(form.y)).toBeGreaterThanOrEqual(world.y - 0.5); expect(sy(form.y + form.h)).toBeLessThanOrEqual(world.y + world.h + 0.5)
    }
  })
  it("area: 'world' is the same as the rect it used to spell out", () => {
    const old = compile({ ...walkthrough, script: JSON.parse(JSON.stringify(walkthrough.script).replace('"area":"world"', '"area":[0,0,900,720]')) }, { baseDir })
    expect(JSON.stringify(old.tracks)).toBe(JSON.stringify(land.tracks))
  })
  it('validates: unknown layout, unknown address', () => {
    const src = production({ size: [400, 300], fonts: INTER, script: camera.fit('box'), stage: column({}, rect({ id: 'box', width: 50, height: 50 }), text({ id: 't', text: 'Hi', font: { size: 16 } })),
      layouts: { square: { size: [300, 300], nodes: { box: { width: 80 }, nope: { hidden: true } } } } })
    expect(compile(src, { baseDir, layout: 'tall' }).diagnostics.map((d) => d.code)).toEqual(['unknown-layout'])
    const sq = compile(src, { baseDir, layout: 'square' })
    expect(sq.diagnostics.map((d) => d.code)).toEqual(['layout-target'])
    expect(find(sq, 'box').box.w).toBe(80)
    expect(compile({ ...src, script: wait(1) }, { baseDir }).size).toEqual([400, 300]) // default unchanged
  })
})
