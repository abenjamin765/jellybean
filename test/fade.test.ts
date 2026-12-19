// A state that swaps two sibling labels (no clip) fades them smoothly over its duration, in every layout:
// no 30 fps sample may jump (a 120 ms eased fade used to drop 1 → 0.38 in one sample).
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { column, production, row, sequence, state, text, wait } from '../src/author'
import { INTER, theme } from '../src/props'

const badge = row({ id: 'badge', kind: 'rect', pad: [4, 10, 4, 10], radius: 999, fill: theme.accentSoft, states: { viewed: { applied: { hidden: true }, viewed: { hidden: false } } } },
  text({ id: 'applied', text: 'Applied', font: { size: 13, weight: 600 } }),
  text({ id: 'viewed', text: 'Viewed by recruiter', font: { size: 13, weight: 600 }, hidden: true }))
const src = production({ size: [1280, 720], fonts: INTER, tail: 300,
  layouts: { portrait: { size: [1080, 1920], nodes: { card: { width: 900 } } } },
  stage: column({ align: 'center', justify: 'center' }, column({ id: 'card', kind: 'rect', width: 600, pad: 20, gap: 10 }, text({ text: 'Senior Product Designer', font: { size: 20 } }), badge)),
  script: sequence(wait(500), state('card.badge', 'viewed', { duration: 400 })) })

describe('swapping sibling labels with a state', () => {
  for (const layout of [undefined, 'portrait']) it(`fades smoothly over the duration (${layout ?? 'default'} layout)`, () => {
    const c = compile(src, { baseDir: '.', layout })
    expect(c.diagnostics).toEqual([])
    const vis = (id: string, t: number) => (evaluate(c, t).values[`card.badge.${id}:vis`] ?? 1) as number
    for (const id of ['applied', 'viewed']) {
      const samples = Array.from({ length: 20 }, (_, i) => vis(id, 480 + (i * 1000) / 30))
      const jump = Math.max(...samples.slice(1).map((v, i) => Math.abs(v - samples[i])))
      expect(jump).toBeLessThan(0.2)
    }
    expect(vis('applied', 500 + 0.25 * 400)).toBeGreaterThan(0.4) // still fading a quarter of the way in
    expect(vis('applied', 900)).toBe(0); expect(vis('viewed', 900)).toBe(1) // done when the state is
  })
})
