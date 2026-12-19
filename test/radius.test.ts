// Corner radius like CSS border-radius: one radius for both axes, clamped to half the shorter side, so a short
// wide box with a big radius is a pill, not an oval (SVG with only rx clamps each axis on its own).
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderSVG } from '../src/render-svg'
import { column, group, image, production, rect, wait } from '../src/author'
import { INTER } from '../src/props'

describe('corner radius', () => {
  const c = compile(production({ size: [400, 200], fonts: INTER, script: wait(1), stage: column({ gap: 10 },
    rect({ id: 'a', width: 120, height: 27, radius: 24 }),
    rect({ id: 'b', width: 120, height: 27, radius: 9999, stroke: '#000', strokeWidth: 2 }),
    rect({ id: 'c', width: 120, height: 40, radius: 8 }),
    column({ id: 'clip', width: 120, height: 27, radius: 9999, clip: true }, rect({ width: 200, height: 40 })),
    group({}, image({ id: 'img', src: 'assets/none.png', width: 120, height: 27, radius: 24 }))) }), { baseDir: '.' })
  const svg = renderSVG(c, evaluate(c, 0))
  const corners = (id: string) => [...svg.matchAll(new RegExp(`<(?:g id="${id}"[^>]*><rect|clipPath id="(?:cl|im)-${id}"><rect)[^>]*?height="([\\d.]+)" rx="([\\d.]+)" ry="([\\d.]+)"`, 'g'))].map((m) => [+m[1], +m[2], +m[3]])
  it('a short pill gets equal rx and ry, half its height', () => {
    expect(corners('a')).toEqual([[27, 13.5, 13.5]])
    expect(corners('b')).toEqual([[25, 12.5, 12.5]]) // stroke inset: half of the inner height
  })
  it('small radii are unchanged', () => expect(corners('c')).toEqual([[40, 8, 8]]))
  it('clip paths and image masks follow the same rule', () => {
    expect(corners('clip')).toEqual([[27, 13.5, 13.5]])
    expect(corners('img')).toEqual([[27, 13.5, 13.5]])
  })
})
