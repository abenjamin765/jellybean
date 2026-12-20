// Keyed morph: list items match by key across two trees, so removals, reorders and inserts read as such.
import { describe, expect, it } from 'vitest'
import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { boxAt } from '../src/render-svg'
import { index } from '../src/layout'
import { column, group, morph, production, rect, sequence, text, wait } from '../src/author'
import { INTER } from '../src/props'
import type { Node, Resolved, Value } from '../src/model'

const row = (key: string, label: string): Node => ({ ...column({ id: `r-${label.toLowerCase()}`, kind: 'rect', width: 300, pad: 10, fill: '#eeeeee' }, text({ id: 'label', text: label, font: { size: 16 }, fill: '#111111' })), key })
const list = (id: string, rows: [string, string][], o: Partial<Node> = {}) => column({ id, width: 300, gap: 8, x: 0, y: 0, ...o }, ...rows.map(([k, l]) => row(k, l)))
const film = (before: [string, string][], after: [string, string][]) => assertValid(compile(production({
  size: [640, 400], fonts: INTER, background: '#ffffff', tail: 200,
  stage: group({ id: 'g', width: 300, height: 300 }, list('a', before), list('b', after, { hidden: true })),
  script: sequence(wait(100), morph('a', 'b', { duration: 600 }), wait(100)),
}), { baseDir: '.' }))
const t0 = 100, t1 = 700

const probe = (c: ReturnType<typeof film>) => {
  const nodes = index(c.scene), parent = new Map<string, Resolved>()
  for (const n of nodes.values()) for (const ch of n.children) parent.set(ch.id, n)
  const v = (t: number) => evaluate(c, t).values
  const num = (x: Record<string, Value>, k: string, d: number) => (typeof x[k] === 'number' ? (x[k] as number) : d)
  /** opacity actually shown, multiplied down from the stage */
  const shown = (id: string, t: number) => { const x = v(t); let o = 1; for (let n: Resolved | undefined = nodes.get(id); n; n = parent.get(n.id)) o *= num(x, `${n.id}:opacity`, n.opacity ?? 1) * num(x, `${n.id}:vis`, n.hidden ? 0 : 1); return o }
  const y = (id: string, t: number) => boxAt(nodes.get(id)!, v(t)).y
  return { shown, y }
}

describe('keyed morph', () => {
  it('a removed row fades out where it stands while the rows below slide up into its place', () => {
    const c = film([['1', 'Amara'], ['2', 'Harbour'], ['3', 'Pinecone']], [['2', 'Harbour'], ['3', 'Pinecone']])
    const p = probe(c)
    expect(p.shown('a.r-amara', t0 + 150)).toBeLessThan(1) // fading
    expect(p.shown('a.r-amara', t0 + 150)).toBeGreaterThan(0)
    expect(p.shown('a.r-amara', t1)).toBe(0)
    // Harbour (b's copy) starts where a's Harbour was (second slot) and ends in the first slot
    expect(p.y('b.r-harbour', t0 + 1)).toBeCloseTo(p.y('a.r-harbour', t0 - 1), 0)
    expect(p.y('b.r-harbour', t1)).toBeCloseTo(0, 0)
    expect(p.y('b.r-harbour', t0 + 300)).toBeGreaterThan(0) // sliding, not jumping
    // it is the same row throughout: its text never crossfades (b's copy fully visible from the start)
    expect(p.shown('b.r-harbour.label', t0 + 50)).toBe(1)
    expect(p.shown('a.r-harbour.label', t0 + 50)).toBe(0)
  })
  it('a reordered row moves; an inserted row fades in once its space has opened', () => {
    const c = film([['1', 'Amara'], ['2', 'Harbour']], [['2', 'Harbour'], ['1', 'Amara'], ['4', 'Northwind']])
    const p = probe(c)
    expect(p.y('b.r-amara', t0 + 1)).toBeCloseTo(0, 0)
    expect(p.y('b.r-amara', t1)).toBeGreaterThan(p.y('b.r-harbour', t1))
    expect(p.shown('b.r-northwind', t0 + 200)).toBe(0)
    expect(p.shown('b.r-northwind', t1)).toBe(1)
  })
  it('without keys, morph is the shared-element crossfade it was', () => {
    const plain = assertValid(compile(production({
      size: [640, 400], fonts: INTER, background: '#ffffff', tail: 200,
      stage: group({ id: 'g', width: 300, height: 300 }, rect({ id: 'a', x: 0, y: 0, width: 100, height: 50, fill: '#ff0000' }), rect({ id: 'b', x: 0, y: 100, width: 200, height: 80, fill: '#0000ff', hidden: true })),
      script: sequence(wait(100), morph('a', 'b', { duration: 600 }), wait(100)),
    }), { baseDir: '.' }))
    expect(Object.keys(plain.tracks).some((k) => k.endsWith(':cs'))).toBe(true)
  })
})
