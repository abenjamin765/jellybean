// resvg panicked (geom.rs unwrap on None) on a cursor fading in far off-canvas after a camera cut.
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import { renderPNG } from '../src/export'
import { renderSVG } from '../src/render-svg'
import { evaluate } from '../src/timeline'
import { camera, cursor, group, production, rect, sequence, wait } from '../src/author'
import { INTER } from '../src/props'

describe('cursor far off-canvas', () => {
  // the cursor rests at the left of a wide stage; the camera cuts to a box 3000 px away, then the cursor fades in
  const c = compile(production({
    size: [1280, 720], fonts: INTER, tail: 0.5,
    stage: group({ width: 4400, height: 720 }, rect({ id: 'far', x: 4000, y: 300, width: 200, height: 100, fill: '#3366ff' })),
    script: sequence(cursor.hide({ duration: 0 }), camera.fit('far', { duration: 0, maxZoom: 4 }), cursor.show({ duration: 0.6 }), wait(0.6)),
  }), { baseDir: '.' })
  it('compiles', () => expect(c.diagnostics.filter((d) => d.level === 'error')).toEqual([]))
  it('renders every frame of the fade without crashing', () => {
    for (const t of [0.1, 0.2, 0.3, 0.5]) expect(renderPNG(c, t, '.').length).toBeGreaterThan(100)
  })
  it('leaves an off-canvas cursor out of the frame', () => {
    expect(renderSVG(c, evaluate(c, 0.3))).not.toContain('id="cursor"')
  })
})
