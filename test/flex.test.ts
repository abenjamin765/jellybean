// The fast showcase compiles cleanly, cuts land on bar lines, and every cursor press lands on its beat.
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import film from '../examples/commercial/flex'

const c = compile(film, { baseDir: '.' })
const B = 60000 / 140
describe('Everything, at once', () => {
  it('compiles with no diagnostics', () => expect(c.diagnostics).toEqual([]))
  it('ends after 17 bars', () => expect(c.duration).toBe(Math.round(17 * 4 * B)))
  it('lands each camera move on a beat', () => {
    const fits = c.cues.filter((q) => q.action === 'camera' && q.target && q.t1 > 0)
    for (const f of fits) expect(Math.abs(f.t1 / B - Math.round(f.t1 / B))).toBeLessThan(0.01)
  })
  it('has sound on every bar', () => {
    for (let bar = 0; bar < 16; bar++) expect(c.audio!.some((e) => e.t >= bar * 4 * B && e.t < (bar + 1) * 4 * B)).toBe(true)
  })
})
