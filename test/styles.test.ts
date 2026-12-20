// The styles film compiles cleanly, lasts 15 bars, and has sound in every bar.
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import film from '../examples/commercial/styles'

const c = compile(film, { baseDir: '.' })
describe('Any look', () => {
  it('compiles with no diagnostics', () => expect(c.diagnostics).toEqual([]))
  it('ends after 15 bars', () => expect(c.duration).toBe(30000))
  it('has sound on every bar', () => {
    for (let bar = 0; bar < 14; bar++) expect(c.audio!.some((e) => e.t >= bar * 2000 && e.t < (bar + 1) * 2000)).toBe(true)
  })
})
