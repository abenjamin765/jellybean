import { describe, expect, it } from 'vitest'
import { interpolate } from '../src/timeline'
import { createMeasurer } from '../src/text'
import { INTER } from '../src/props'

describe('glass and tracking', () => {
  it('interpolates #rrggbbaa (alpha is a fourth channel; plain hex stays plain)', () => {
    expect(interpolate('#ffffff00', '#ffffff80', 0.5)).toBe('#ffffff40')
    expect(interpolate('#000000', '#ffffff00', 0.5)).toBe('#80808080')
    expect(interpolate('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
  it('letterSpacing adds after every character, like CSS', () => {
    const m = createMeasurer(INTER, '.')
    const plain = m.advances(['a', 'b', 'c'], { size: 40 }), tight = m.advances(['a', 'b', 'c'], { size: 40, letterSpacing: -2 })
    expect(tight[3]).toBeCloseTo(plain[3] - 6, 5)
  })
})
