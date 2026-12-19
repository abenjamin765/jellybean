// Phase 4: exposed parameters, theme tokens, direction presets.
import { describe, expect, it } from 'vitest'
import { assertValid, compile } from '../src/compile'
import { bind } from '../src/params'
import { DIRECTIONS } from '../src/direction'
import { column, cursor, production, reveal, sequence, text, wait } from '../src/author'
import { INTER } from '../src/props'
import { index } from '../src/layout'
import follow from '../examples/follow'
import type { Source } from '../src/model'
import { validateCompiled, validateSource } from '../src/validate'
import { renderSVG } from '../src/render-svg'
import { evaluate } from '../src/timeline'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const baseDir = new URL('..', import.meta.url).pathname
const codes = (c: { diagnostics: { code: string }[] }) => c.diagnostics.map((d) => d.code)
const find = (c: ReturnType<typeof compile>, suffix: string) => [...index(c.scene)].find(([id]) => id === suffix || id.endsWith(`.${suffix}`))![1]
const choreography = (c: ReturnType<typeof compile>) => c.cues.map((q) => `${q.action}:${q.target ?? ''}`)

describe('parameters', () => {
  const src = production({
    size: [400, 200], fonts: INTER, params: { title: { type: 'string', default: 'Hello' }, w: { type: 'number', default: 120, min: 40 } },
    stage: column({ id: 'col', pad: 20 }, text({ id: 'h', text: '{{title}}, world', font: { size: 20 }, fill: '{{accent}}' }), column({ id: 'box', width: '{{w}}' as never, height: 10 })),
    script: reveal('h'),
  })
  it('splices strings, keeps types for whole-value placeholders, and binds theme tokens', () => {
    const { source, diagnostics } = bind(src, { title: 'Hi', accent: '#ff0000', w: 200 })
    expect(diagnostics).toEqual([])
    const [h, box] = source.stage.children!
    expect([h.text, h.fill, box.width]).toEqual(['Hi, world', '#ff0000', 200])
    const c = assertValid(compile(src, { baseDir, params: { w: 200 } }))
    expect(find(c, 'box').box.w).toBe(200)
  })
  it('rejects unknown names, wrong types, out-of-range values and undeclared placeholders', () => {
    expect(codes(bind(src, { nope: 1 }))).toEqual(['unknown-param'])
    expect(codes(bind(src, { accent: 'red' }))).toEqual(['param-value'])
    expect(codes(bind(src, { w: 10 }))).toEqual(['param-value'])
    expect(codes(bind({ ...src, script: reveal('{{missing}}') } as Source))).toEqual(['missing-param'])
  })
  it('re-theming changes paint only: same layout, same choreography', () => {
    const a = assertValid(compile(follow, { baseDir }))
    const b = assertValid(compile(follow, { baseDir, params: { accent: '#e5484d', surface: '#20232d', ink: '#f4f5f8' } }))
    expect(choreography(b)).toEqual(choreography(a))
    const boxes = (c: typeof a) => [...index(c.scene)].map(([id, n]) => [id, n.box])
    expect(boxes(b)).toEqual(boxes(a))
    expect(find(b, 'card.detail.fulfill').fill).toBe('#e5484d')
  })
})

describe('direction presets', () => {
  const a = assertValid(compile(follow, { baseDir }))
  const com = assertValid(compile(follow, { baseDir, direction: 'commercial' }))
  const tut = assertValid(compile(follow, { baseDir, direction: 'tutorial' }))
  it('perform the same choreography at different pacing', () => {
    expect(choreography(com)).toEqual(choreography(a))
    expect(choreography(tut)).toEqual(choreography(a))
    expect(com.duration).toBeLessThan(a.duration)
    expect(tut.duration).toBeGreaterThan(a.duration * 1.3)
    expect(tut.direction?.name).toBe('tutorial')
  })
  it('tempo scales every time uniformly', () => {
    const k = assertValid(compile(follow, { baseDir, direction: { name: 'slow', tempo: 2 } }))
    k.cues.forEach((q, i) => { expect(Math.abs(q.t0 - 2 * a.cues[i].t0)).toBeLessThanOrEqual(1); expect(Math.abs(q.t1 - 2 * a.cues[i].t1)).toBeLessThanOrEqual(1) })
  })
  it('fills only what a cue leaves unset; holds follow actions', () => {
    const s = production({
      size: [400, 200], fonts: INTER,
      stage: column({ pad: 20, gap: 10 }, text({ id: 'a', text: 'A', font: { size: 20 } }), text({ id: 'b', text: 'B', font: { size: 20 } })),
      script: sequence(reveal('a'), reveal('b', { from: 'below' }), cursor.click('a'), wait(100)),
    })
    const c = assertValid(compile(s, { baseDir, direction: DIRECTIONS.tutorial }))
    expect(c.tracks['a:ty']).toBeUndefined() // preset 'fade' filled in
    expect(c.tracks['b:ty']).toBeDefined() // explicit 'below' kept
    const plain = assertValid(compile(s, { baseDir, direction: { ...DIRECTIONS.tutorial, hold: 0 } }))
    expect(c.duration - plain.duration).toBe(Math.round(DIRECTIONS.tutorial.hold * DIRECTIONS.tutorial.tempo))
    expect(() => compile(s, { baseDir, direction: 'nope' })).toThrow(/unknown direction/)
  })
})

describe('JSON Schema (R06)', () => {
  it('generated schemas are current with src/model.ts', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'schema-'))
    for (const t of ['Source', 'Compiled']) {
      execFileSync('npx', ['ts-json-schema-generator', '--path', 'src/model.ts', '--type', t, '--tsconfig', 'tsconfig.json', '--no-type-check', '-o', join(tmp, `${t}.json`)], { cwd: baseDir })
      expect(readFileSync(join(tmp, `${t}.json`), 'utf8'), `run pnpm schema (${t})`).toBe(readFileSync(join(baseDir, `schema/${t.toLowerCase()}.schema.json`), 'utf8'))
    }
  }, 60_000)
  it('example sources and their compiled productions validate', () => {
    for (const s of [follow]) {
      const json = JSON.parse(JSON.stringify(s))
      expect(validateSource(json)).toEqual([])
      expect(validateCompiled(JSON.parse(JSON.stringify(compile(json, { baseDir }))))).toEqual([])
    }
  })
  it('rejects unsafe or malformed packages with paths', () => {
    const bad = (f: (s: any) => void) => { const s = JSON.parse(JSON.stringify(follow)); f(s); return validateSource(s).map((d) => d.message).join('; ') }
    expect(bad((s) => (s.fonts[0].src = '../../etc/passwd.ttf'))).toMatch(/fonts\/0\/src/)
    expect(bad((s) => (s.fonts[0].src = 'https://evil.test/x.ttf'))).toMatch(/fonts\/0\/src/)
    expect(bad((s) => (s.background = '"/><script>alert(1)</script>'))).toMatch(/background/)
    expect(bad((s) => (s.stage.onload = 'x'))).toMatch(/onload/)
    expect(bad((s) => (s.script.seq[0] = { action: 'explode', target: 'x' }))).toMatch(/script/)
    const c = JSON.parse(JSON.stringify(compile(follow, { baseDir })))
    c.scene.children[0].d = 'M0 0" onload="alert(1)'
    expect(validateCompiled(c).map((d) => d.message).join()).toMatch(/pattern/)
  })
  it('the renderer escapes attribute values even for unvalidated input', () => {
    const c = compile(follow, { baseDir })
    const evil = JSON.parse(JSON.stringify(c))
    evil.background = '"/><image href="x" onerror="alert(1)'
    expect(renderSVG(evil, evaluate(evil, 0))).not.toMatch(/<image|onerror="/)
  })
})

describe('hero 05: one production, re-branded and re-themed, two directions', () => {
  it('every combination compiles cleanly and performs the same choreography', () => {
    const brand = JSON.parse(readFileSync(join(baseDir, 'examples/brands/fernhill.json'), 'utf8'))
    const all = [undefined, brand].flatMap((params) => ['commercial', 'tutorial'].map((direction) => compile(JSON.parse(JSON.stringify(follow)), { baseDir, params, direction })))
    for (const c of all) expect(c.diagnostics).toEqual([])
    for (const c of all) expect(choreography(c)).toEqual(choreography(all[0]))
    expect(find(all[2], 'desk.bar.title').text).toBe('Fernhill Dispatch')
    expect(all[1].duration / all[0].duration).toBeGreaterThan(1.6) // tutorial vs commercial pacing
  }, 30_000)
})
