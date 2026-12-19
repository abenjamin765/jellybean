// Phase 7: reference productions. Each must compile cleanly and keep its own motion language.
import { describe, expect, it } from 'vitest'
import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderSVG } from '../src/render-svg'
import { column, group, production, text } from '../src/author'
import { INTER } from '../src/props'
import commercial from '../examples/ref-commercial'

const baseDir = new URL('..', import.meta.url).pathname
const sampled = (c: ReturnType<typeof compile>, step = 100) => Array.from({ length: Math.floor(c.duration / step) + 1 }, (_, i) => evaluate(c, i * step))
const num = (f: ReturnType<typeof evaluate>, k: string, d: number) => (typeof f.values[k] === 'number' ? (f.values[k] as number) : d)

describe('screen-space layers', () => {
  const src = (screen: boolean, nested = false) => production({
    size: [400, 200], fonts: INTER, script: { action: 'camera', fit: 'a', maxZoom: 2, duration: 0 },
    stage: group({}, column({ id: 'a', x: 20, y: 20 }, text({ text: 'world', font: { size: 20 } })),
      nested ? group({ id: 'wrap' }, column({ id: 'cap', screen, x: 0, y: 150 }, text({ text: 'caption', font: { size: 20 } })))
        : column({ id: 'cap', screen, x: 0, y: 150 }, text({ text: 'caption', font: { size: 20 } }))),
  })
  it('a screen layer is drawn outside the camera group, so the camera never moves it', () => {
    const c = assertValid(compile(src(true), { baseDir }))
    /** Is the caption nested inside the camera group? (count open <g> between the two) */
    const insideCamera = (svg: string) => {
      const between = svg.slice(svg.indexOf('<g id="camera"'), svg.indexOf('<g id="cap"'))
      return (between.match(/<g[\s>]/g) ?? []).length - (between.match(/<\/g>/g) ?? []).length > 0
    }
    expect(insideCamera(renderSVG(c, evaluate(c, 0)))).toBe(false)
    const world = assertValid(compile(src(false), { baseDir }))
    expect(insideCamera(renderSVG(world, evaluate(world, 0)))).toBe(true) // without the flag the camera moves it
  })
  it('screen on a nested node is reported', () => {
    const c = compile(src(true, true), { baseDir })
    expect(c.diagnostics.map((d) => d.code)).toContain('screen-nested')
  })
})

describe('reference 1: cinematic commercial', () => {
  const c = assertValid(compile(commercial, { baseDir }))
  const frames = sampled(c)
  it('compiles cleanly under the commercial direction', () => {
    expect(c.diagnostics).toEqual([])
    expect(c.direction?.name).toBe('commercial')
  })
  it('motion language: no cursor ever, the camera pushes in tight and cuts, cards are screen-space', () => {
    expect(Math.max(...frames.map((f) => num(f, 'cursor:opacity', 1)))).toBe(0)
    expect(Math.max(...frames.map((f) => num(f, 'camera:zoom', 1)))).toBeGreaterThan(2)
    const cuts = c.cues.filter((q) => q.action === 'camera' && q.t1 === q.t0)
    expect(cuts.length).toBeGreaterThanOrEqual(1)
    expect(c.scene.children.filter((n) => n.screen).map((n) => n.id)).toEqual(['title', 'end'])
  })
})
