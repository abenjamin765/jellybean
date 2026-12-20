// Seamless loops: `loop: true` (or the 'landing' direction) returns every animated value to its start, so the
// frame after the last is the first: no seam in the player, GIF, WebP or MP4.
import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { frameTimes, renderPNG } from '../src/export'
import { camera, column, cursor, production, reveal, sequence, set, state, type, wait } from '../src/author'
import { INTER, SearchBar } from '../src/props'
import type { Source } from '../src/model'

const search = SearchBar({ id: 'search', placeholder: 'Search' })
const film = (o: Partial<Source> = {}) => production({ size: [480, 270], fps: 20, fonts: INTER, background: '#f4f5f8', ...o,
  stage: column({ align: 'center', justify: 'center', width: 480, height: 270 }, search),
  script: sequence(reveal(search, { from: 'below' }), cursor.click(search.field), state(search, 'focused'), type(search.query, 'plans'), camera.fit(search, { maxZoom: 1.4 }), wait(300)) })

const numbers = (v: Record<string, unknown>) => Object.entries(v).filter(([, x]) => typeof x === 'number') as [string, number][]
const diff = async (a: Buffer, b: Buffer) => {
  const [x, y] = await Promise.all([a, b].map((p) => sharp(p).raw().toBuffer()))
  let d = 0; for (let i = 0; i < x.length; i++) d += Math.abs(x[i] - y[i])
  return d / x.length
}

describe('seamless loops', () => {
  it('the landing direction loops: the end state is the start state', () => {
    const c = assertValid(compile(film({ direction: 'landing' }), { baseDir: '.' }))
    expect(c.loop).toBe(true)
    expect(c.diagnostics.filter((d) => d.code === 'loop-seam')).toEqual([])
    const a = evaluate(c, 0).values, b = evaluate(c, c.duration).values
    for (const [k, v] of numbers(a)) expect(b[k], k).toBeCloseTo(v, 3)
    for (const [k, v] of Object.entries(a)) if (typeof v === 'string') expect(b[k], k).toBe(v)
  })
  it('exported frames wrap with no bigger jump than between neighbours', async () => {
    const c = assertValid(compile(film({ loop: true }), { baseDir: '.' }))
    const ts = frameTimes(c)
    expect(ts.at(-1)).toBeLessThan(c.duration) // the frame at `duration` is frame 0 again: not exported twice
    const last = renderPNG(c, ts.at(-1)!, '.'), first = renderPNG(c, ts[0], '.'), prev = renderPNG(c, ts.at(-2)!, '.')
    expect(await diff(last, first)).toBeLessThanOrEqual(Math.max(0.5, 2 * (await diff(prev, last))))
  })
  it('without loop nothing returns, and frames end at the duration', () => {
    const c = assertValid(compile(film(), { baseDir: '.' }))
    expect(c.loop).toBeUndefined()
    expect(frameTimes(c).at(-1)).toBeGreaterThan(c.duration - 1000 / c.fps)
  })
  it('a value that cannot be eased back is snapped and reported', () => {
    const c = compile(production({ size: [200, 100], fonts: INTER, background: '#ffffff', loop: true,
      stage: column({ id: 'g' }, SearchBar({ id: 's', placeholder: 'x' })),
      script: sequence(wait(100), set('s.field', 'stroke', 'none'), wait(100)) }), { baseDir: '.' })
    expect(c.diagnostics.map((d) => d.code)).toContain('loop-seam')
  })
})
