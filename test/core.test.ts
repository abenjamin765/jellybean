import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { compile, assertValid, CompileError } from '../src/compile'
import { evaluate, ease, sample } from '../src/timeline'
import { renderSVG } from '../src/render-svg'
import { index } from '../src/layout'
import { column, cursor, parallel, production, reveal, rect, sequence, set, text, type } from '../src/author'
import { INTER, Results, SearchBar } from '../src/props'
import search from '../examples/search'
import type { Compiled, Source } from '../src/model'

const baseDir = new URL('..', import.meta.url).pathname
const build = (s: Source) => compile(s, { baseDir })
const c = assertValid(build(search))
const svgAt = (cc: Compiled, t: number) => renderSVG(cc, evaluate(cc, t))
const hash = (s: string) => createHash('sha256').update(s).digest('hex')

describe('timeline', () => {
  it('eases hit their endpoints and stay monotone', () => {
    for (const e of ['in', 'out', 'inOut', 'house', 'settle', 'trip'] as const) {
      expect(ease(e, 0)).toBe(0)
      expect(ease(e, 1)).toBe(1)
      let prev = 0
      for (let t = 0.01; t < 1; t += 0.01) { const v = ease(e, t); expect(v).toBeGreaterThanOrEqual(prev - 1e-9); prev = v }
    }
  })
  it('samples base before, interpolates within, holds after', () => {
    const tr = { base: 0, segments: [{ t0: 100, t1: 200, from: 0, to: 10, ease: 'linear' as const, cue: 'x' }] }
    expect([sample(tr, 50), sample(tr, 150), sample(tr, 500)]).toEqual([0, 5, 10])
  })
})

describe('determinism (H05)', () => {
  const fps = 60, times = Array.from({ length: Math.floor((c.duration * fps) / 1000) + 1 }, (_, i) => (i * 1000) / fps)
  it('direct seek, forward playback, reverse playback and a JSON round-trip agree on every frame', () => {
    const forward = times.map((t) => hash(svgAt(c, t)))
    const reverse = [...times].reverse().map((t) => hash(svgAt(c, t))).reverse()
    const roundTrip: Compiled = JSON.parse(JSON.stringify(c))
    const shuffled = times.map((t, i) => [t, i] as const).sort((a, b) => hash(String(a[0])).localeCompare(hash(String(b[0]))))
    const seeks: string[] = []
    for (const [t, i] of shuffled) seeks[i] = hash(svgAt(roundTrip, t))
    expect(reverse).toEqual(forward)
    expect(seeks).toEqual(forward)
  })
  it('compiling twice yields identical productions (seeded randomness only)', () => {
    expect(JSON.stringify(build(search))).toBe(JSON.stringify(c))
  })
})

describe('semantic choreography', () => {
  it('compiles the reference story without diagnostics', () => {
    expect(c.diagnostics).toEqual([])
    expect(c.cues.map((q) => q.action)).toEqual(['reveal', 'reveal', 'click', 'state', 'type', 'reveal', 'reveal', 'reveal', 'reveal', 'camera', 'click', 'state', 'camera'])
  })

  it('H01: click aims at the named part wherever layout puts it', () => {
    const at = (pad: number, width: number) => {
      const bar = SearchBar({ id: 'search', placeholder: 'Search', width })
      const cc = assertValid(build(production({ size: [1280, 720], fonts: INTER, stage: column({ align: 'center', pad: [pad, 0, 0, 0] }, bar), script: cursor.click(bar.field) })))
      const field = index(cc.scene).get('search.field')!.box
      const f = evaluate(cc, cc.duration)
      return { cursor: [f.values['cursor:x'], f.values['cursor:y']], center: [field.x + field.w / 2, field.y + field.h / 2] }
    }
    const a = at(100, 640), b = at(400, 420)
    expect(a.cursor).toEqual(a.center.map((v) => Math.round(v * 1000) / 1000))
    expect(b.cursor).toEqual(b.center.map((v) => Math.round(v * 1000) / 1000))
    expect(a.cursor).not.toEqual(b.cursor)
  })

  it('types grapheme by grapheme with the caret following measured advances', () => {
    const q = index(c.scene).get('search.field.input.query')!
    const typeCue = c.cues.find((x) => x.action === 'type')!
    const mid = (typeCue.t0 + typeCue.t1) / 2
    const f = evaluate(c, mid)
    const n = f.values['search.field.input.query:chars'] as number
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThan(q.graphemes!.length)
    expect(f.values['search.field.input.caret:tx']).toBe(q.advances![n])
    expect(svgAt(c, mid)).toContain(`>${q.graphemes!.slice(0, n).join('')}</text>`)
  })

  it('reveals a headline word by word (kinetic type expanded to explicit tracks)', () => {
    const nodes = index(c.scene)
    const [w0, w1] = [nodes.get('headline.w0')!, nodes.get('headline.w1')!]
    expect([w0.text, w1.text]).toEqual(['Find', 'anything.'])
    expect(w1.box.x).toBeGreaterThan(w0.box.x + w0.box.w)
    const t = c.tracks['headline.w1:opacity'].segments[0].t0 - 1
    expect(evaluate(c, t).values['headline.w0:opacity']).toBeGreaterThan(0)
    expect(evaluate(c, t).values['headline.w1:opacity']).toBe(0)
  })

  it('camera fit frames the target and reset returns home', () => {
    const fit = c.cues.find((q) => q.action === 'camera')!
    const row = index(c.scene).get('results.r0')!.box
    const v = evaluate(c, fit.t1).values
    expect(v['camera:cx']).toBeCloseTo(row.x + row.w / 2, 2)
    expect(v['camera:zoom']).toBeGreaterThan(1)
    expect(evaluate(c, c.duration).values['camera:zoom']).toBe(1)
  })
})

describe('validation', () => {
  const tiny = (script: Source['script'], stage = column({}, rect({ id: 'box', width: 100, height: 40, fill: '#fff' }))) =>
    build(production({ size: [640, 360], fonts: INTER, stage, script }))
  it('reports missing targets with the cue path', () => {
    const r = tiny(sequence(reveal('box'), cursor.click('nope')))
    expect(r.diagnostics).toMatchObject([{ level: 'error', code: 'missing-target', path: 'script.seq[1]' }])
    expect(() => assertValid(r)).toThrow(CompileError)
  })
  it('rejects conflicting writes to the same property', () => {
    const r = tiny(parallel(reveal('box'), set('box', 'opacity', 0.5, { duration: 300 })))
    expect(r.diagnostics.map((d) => d.code)).toEqual(['conflict'])
    expect(r.diagnostics[0].message).toMatch(/box:opacity/)
  })
  it('H04: reports overflow instead of silently clipping', () => {
    const res = Results({ id: 'r', items: ['A label that is much too long for this card'], width: 200 })
    const r = tiny(reveal(res), column({}, res))
    expect(r.diagnostics.some((d) => d.code === 'overflow' && d.path === 'r.r0.label')).toBe(true)
  })
  it('type requires a text node', () => {
    expect(tiny(type('box', 'hi')).diagnostics[0].code).toBe('type-target')
  })
})

describe('layering', () => {
  it('compiler, evaluator and renderer have no DOM dependencies', () => {
    for (const f of ['model', 'author', 'layout', 'timeline', 'compile', 'render-svg', 'props', 'theme', 'params', 'direction']) {
      const code = readFileSync(new URL(`../src/${f}.ts`, import.meta.url), 'utf8')
      expect(code, f).not.toMatch(/\b(document|window|HTMLElement|requestAnimationFrame)\b/)
    }
  })
  it('the player imports only the evaluator and renderer', () => {
    const code = readFileSync(new URL('../src/player.ts', import.meta.url), 'utf8')
    expect([...code.matchAll(/from '\.\/([\w-]+)'/g)].map((m) => m[1]).sort()).toEqual(['model', 'render-svg', 'timeline'])
  })
})

describe('layout: justify', () => {
  it('centres and end-aligns a stack along its main axis; start is the default', async () => {
    const { layout } = await import('../src/layout')
    const { column: col, row: rw, rect: r } = await import('../src/author')
    const m = { advances: () => [], vmetrics: () => ({ ascent: 0, descent: 0 }) } as never
    const y = (j?: 'center' | 'end') => layout(col({ height: 300, gap: 10, justify: j }, r({ id: 'a', width: 10, height: 40 }), r({ id: 'b', width: 10, height: 50 })), [100, 300], m, []).children[0].box.y
    expect([y(), y('center'), y('end')]).toEqual([0, 100, 200])
    const x = layout(rw({ width: 100, justify: 'center' }, r({ id: 'a', width: 20, height: 5 })), [100, 100], m, []).children[0].box.x
    expect(x).toBe(40)
  })
})
