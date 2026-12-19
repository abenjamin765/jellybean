// Phase 7: reference productions. Each must compile cleanly and keep its own motion language.
import { describe, expect, it } from 'vitest'
import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderSVG } from '../src/render-svg'
import { column, group, production, text } from '../src/author'
import { INTER, THEME } from '../src/props'
import commercial from '../examples/ref-commercial'
import walkthrough from '../examples/ref-walkthrough'
import casestudy from '../examples/ref-casestudy'
import hello from '../examples/hello'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { boxAt } from '../src/render-svg'
import { index } from '../src/layout'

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

describe('reference 2: instructional walkthrough', () => {
  const c = assertValid(compile(walkthrough, { baseDir }))
  const nodes = index(c.scene)
  const find = (suffix: string) => [...nodes.values()].find((n) => n.id === suffix || n.id.endsWith(`.${suffix}`))!
  /** a node's box on screen at t (stage → screen through the camera) */
  const onScreen = (id: string, t: number) => {
    const f = evaluate(c, t), b = boxAt(find(id), f.values), z = num(f, 'camera:zoom', 1)
    return { x: (b.x - num(f, 'camera:cx', 640)) * z + 640, w: b.w * z }
  }
  it('compiles cleanly under the tutorial direction', () => {
    expect(c.diagnostics).toEqual([])
    expect(c.direction?.name).toBe('tutorial')
  })
  it('motion language: the cursor does every step, each control is ringed before it is clicked', () => {
    const clicks = c.cues.filter((q) => q.action === 'click')
    expect(clicks.map((q) => q.target!.split('.').at(-1))).toEqual(['i2', 'invite', 'field', 'editor', 'send'])
    for (const q of clicks.filter((q) => !['field', 'editor'].includes(q.target!.split('.').at(-1)!)))
      expect(evaluate(c, q.t0).values[`${find(q.target!).id}:strokeWidth`]).toBe(3)
    const end = evaluate(c, c.duration)
    for (let i = 0; i < 4; i++) expect(end.values[`guide.card.s${i}.dot:fill`]).toBe(THEME.success) // every step ticked off
    expect(num(end, `${find('m3').id}:vis`, 0)).toBe(1)
  })
  it('the camera frames the form beside the screen-space guide, never under it', () => {
    const typing = c.cues.find((q) => q.action === 'type')!
    for (const t of [typing.t0, typing.t1]) {
      const send = onScreen('send', t)
      expect(num(evaluate(c, t), 'camera:zoom', 1)).toBeGreaterThan(1.2)
      expect(send.x + send.w).toBeLessThan(900) // the guide starts at x = 900
    }
  })
})

describe('camera.fit area', () => {
  it('centres the targets in the given screen rect', async () => {
    const { camera } = await import('../src/author')
    const src = production({ size: [400, 200], fonts: INTER, script: camera.fit('a', { pad: 0, maxZoom: 4, area: [0, 0, 200, 200], duration: 0 }),
      stage: group({}, column({ id: 'a', x: 150, y: 50, width: 100, height: 100 })) })
    const c = assertValid(compile(src, { baseDir }))
    const f = evaluate(c, 0), z = num(f, 'camera:zoom', 1)
    expect(z).toBe(2) // 200 / 100
    expect((200 - num(f, 'camera:cx', 0)) * z + 200).toBe(100) // target centre lands at the area's centre x
  })
})

describe('reference 3: design-system case study', () => {
  const c = assertValid(compile(casestudy, { baseDir }))
  const frames = sampled(c)
  it('compiles cleanly under its own direction', () => {
    expect(c.diagnostics).toEqual([])
    expect(c.direction?.name).toBe('editorial')
  })
  it('motion language: lateral travel across a board wider than the frame, no punches, no cursor, ends on the whole board', () => {
    const xs = frames.map((f) => num(f, 'camera:cx', 640)), zs = frames.map((f) => num(f, 'camera:zoom', 1))
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2000)
    expect(Math.max(...zs)).toBeLessThanOrEqual(1.3)
    expect(zs.at(-1)!).toBeLessThan(0.5)
    expect(Math.max(...frames.map((f) => num(f, 'cursor:opacity', 1)))).toBe(0)
    const m = c.cues.find((q) => q.action === 'morph')!
    expect(index(c.scene).has('comp.specs.cards.stage.slot.stat') && m.target!.endsWith('stat')).toBe(true) // the specimen leaves the system…
    const live = 'prod.frame.app.stats.live'
    expect([num(evaluate(c, m.t0 - 1), `${live}:vis`, 0), num(evaluate(c, c.duration), `${live}:vis`, 0)]).toEqual([0, 1]) // …and lands in the product
  })
  it('content wholly off the canvas is not drawn (resvg panics on off-canvas filters and clips)', () => {
    const svg = renderSVG(c, evaluate(c, 0))
    expect(svg).not.toContain('filter="url(#sh-prod.frame.app)"') // the product window is 2,600 px off to the right
    // and the frame rasterizes (run apart: the panic aborts the process)
    const out = execFileSync('npx', ['tsx', 'src/cli.ts', 'examples/ref-casestudy.ts', '--out', join(tmpdir(), 'cs-cull'), '--png', '0'], { cwd: baseDir, encoding: 'utf8' })
    expect(JSON.parse(out).files.some((f: string) => f.endsWith('frame-0.png'))).toBe(true)
  }, 60_000)
})

describe('docs', () => {
  it('the getting-started example compiles cleanly', () => expect(compile(hello, { baseDir }).diagnostics).toEqual([]))
})
