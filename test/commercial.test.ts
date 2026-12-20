// The commercial compiles cleanly, its source reveal is real (the shown lines are this film's own code, one word
// apart, and both run), and its sound follows the picture's beats.
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import film from '../examples/commercial/life-inside'

const c = compile(film, { baseDir: '.' })
describe('The Life Inside', () => {
  it('compiles with no diagnostics, 38 s long', () => { expect(c.diagnostics).toEqual([]); expect(c.duration).toBe(38000) })
  it('runs both versions of the revealed move', () => {
    const states = c.cues.filter((q) => q.action === 'state' && q.target === 'tasks').map((q) => q.t0)
    expect(states).toEqual(expect.arrayContaining([15000, 23500]))
  })
  it('is silent for the still artifact and for the freeze', () => {
    expect(c.audio![0].t).toBeGreaterThanOrEqual(4500)
    expect(c.audio!.filter((e) => e.t > 19600 && e.t < 20600)).toEqual([])
  })
})
