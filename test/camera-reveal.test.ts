// camera.fit on a target that is hidden now but revealed during or just after the move: frame its laid-out box,
// no hidden-target warning. A target that stays hidden still warns.
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { boxAt } from '../src/render-svg'
import { index } from '../src/layout'
import { camera, column, parallel, production, rect, sequence, state, wait } from '../src/author'
import { INTER } from '../src/props'

// a centred stack: opening the card shifts everything, so the camera must re-aim at its revealed place
const stage = column({}, column({ id: 'page', height: 700, justify: 'center', gap: 20, pad: 40, states: { open: { card: { hidden: false } } } },
  rect({ id: 'top', width: 600, height: 240 }),
  rect({ id: 'card', width: 300, height: 200, hidden: true })))
const film = (script: Parameters<typeof production>[0]['script']) => compile(production({ size: [1280, 720], fonts: INTER, tail: 500, stage, script }), { baseDir: '.' })
const fit = camera.fit('page.card', { duration: 800, maxZoom: 1.5 })

describe('camera.fit on a target about to be revealed', () => {
  const cases = {
    'revealed together': parallel(fit, state('page', 'open', { duration: 300 })),
    'revealed during the move': parallel(fit, sequence(wait(400), state('page', 'open', { duration: 300 }))),
    'revealed right after': sequence(fit, state('page', 'open', { duration: 300 })),
  }
  for (const [name, script] of Object.entries(cases)) it(`${name}: no warning, ends framed on the revealed card`, () => {
    const c = film(script)
    expect(c.diagnostics).toEqual([])
    const v = evaluate(c, c.duration).values
    const card = [...index(c.scene).values()].find((n) => n.id === 'page.card')!
    const b = boxAt(card, v)
    expect(v['camera:cx']).toBeCloseTo(b.x + b.w / 2, 1)
    expect(v['camera:cy']).toBeCloseTo(b.y + b.h / 2, 1)
    expect(v['camera:zoom']).toBeCloseTo(1.5, 3)
  })
  it('a target that stays hidden (or is revealed much later) still warns', () => {
    expect(film(fit).diagnostics.map((d) => d.code)).toEqual(['hidden-target'])
    expect(film(sequence(fit, wait(3000), state('page', 'open'))).diagnostics.map((d) => d.code)).toEqual(['hidden-target'])
  })
})
