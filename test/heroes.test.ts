// Hero moments 01, 04, 06 (brief-4 numbering), as reference productions with checkable end states.
import { describe, expect, it } from 'vitest'
import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { boxAt } from '../src/render-svg'
import { index } from '../src/layout'
import type { Compiled } from '../src/model'
import assemble from '../examples/assemble'

const baseDir = new URL('..', import.meta.url).pathname
const node = (c: Compiled, suffix: string) => [...index(c.scene)].find(([id]) => id === suffix || id.endsWith(`.${suffix}`))![1]
const at = (c: Compiled, t: number, suffix: string) => boxAt(node(c, suffix), evaluate(c, t).values)
const vis = (c: Compiled, t: number, suffix: string) => evaluate(c, t).values[`${node(c, suffix).id}:vis`] ?? (node(c, suffix).hidden ? 0 : 1)

describe('hero 01: the interface assembles itself', () => {
  const c = assertValid(compile(assemble, { baseDir }))
  it('compiles cleanly with six overlapping arrivals into one window', () => {
    expect(c.diagnostics).toEqual([])
    const morphs = c.cues.filter((q) => q.action === 'morph')
    expect(morphs).toHaveLength(6)
    expect(morphs.every((q, i) => i === 0 || q.t0 < morphs[i - 1].t1)).toBe(true) // all in flight together
  })
  it('ends assembled: every part shown, every block gone, the window centred, data in', () => {
    const end = c.duration
    for (const id of ['nav', 'header', 'mrr', 'users', 'churn', 'chart']) expect(vis(c, end, id), id).toBe(1)
    for (const id of ['p-nav', 'p-head', 'p-s0', 'p-chart', 'tray']) expect(vis(c, end, id), id).toBe(0)
    const app = at(c, end, 'app')
    expect(Math.abs(app.x + app.w / 2 - c.size[0] / 2)).toBeLessThan(1)
    expect(evaluate(c, end).values[`${node(c, 'mrr.value').id}:chars`]).toBe(6)
    expect(at(c, end, 'chart.bars.b6').h).toBeGreaterThan(150)
  })
})
