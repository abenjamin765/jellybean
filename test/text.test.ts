// Multi-line text: line breaking against Chrome, wrap/clamp/align in layout, typing that grows its container.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { createMeasurer, graphemes } from '../src/text'
import { breakLines } from '../src/lines'
import { INTER } from '../src/props'

const baseDir = new URL('..', import.meta.url).pathname
const m = createMeasurer(INTER, baseDir)

const TEXTS = [
  'Hi Maya, thanks for applying to the Senior Product Designer role. Your portfolio stood out to the team — are you free for a 30-minute call this week?',
  'Senior Product Designer · Northwind · Remote (US) · Full-time · Easy Apply · 2 days ago · Over 100 applicants',
  'Looking forward to it! I am available Tuesday or Thursday afternoon, whichever works best for the hiring manager.',
  'A supercalifragilisticexpialidocious word overflows rather than breaking, like the browser does by default.',
  'Line one\nLine two is a little longer than the first and wraps on its own\n\nafter an empty line',
  'well-known state-of-the-art end-to-end user-centred design-system work',
]
const WIDTHS = [140, 220, 300, 420]
const FONTS = [{ size: 14, weight: 400 }, { size: 16, weight: 500 }, { size: 20, weight: 700 }]

describe('line breaking matches Chrome', () => {
  let browser: Browser
  beforeAll(async () => { browser = await chromium.launch() }, 60_000)
  afterAll(() => browser?.close())

  it(`same line starts as Chromium for ${TEXTS.length} texts × ${WIDTHS.length} widths × ${FONTS.length} fonts`, async () => {
    const page = await browser.newPage()
    await page.route('http://t.test/**', (r) => {
      const p = new URL(r.request().url()).pathname
      return p === '/' ? r.fulfill({ contentType: 'text/html', body: `<style>${INTER.map((f) => `@font-face{font-family:Inter;font-weight:${f.weight};src:url(/${f.src})}`).join('')} body{margin:0} div{font-family:Inter;white-space:pre-line;overflow-wrap:normal;font-kerning:normal}</style><div id=d></div>` })
        : r.fulfill({ contentType: 'font/ttf', body: readFileSync(join(baseDir, p)) })
    })
    await page.goto('http://t.test/')
    await page.evaluate(async () => { for (const w of [400, 500, 700]) await document.fonts.load(`${w} 16px Inter`) })
    let cases = 0
    const mismatches: string[] = []
    for (const text of TEXTS) for (const width of WIDTHS) for (const f of FONTS) {
      const gs = graphemes(text)
      const ours = breakLines(gs, m.advances(gs, f), width).map(([s]) => s)
      // Chrome: the line each grapheme sits on, from its range's rect; a line starts where the top changes
      const chrome = await page.evaluate(({ text, width, f }) => {
        const d = document.getElementById('d')!
        Object.assign(d.style, { width: `${width}px`, fontSize: `${f.size}px`, fontWeight: String(f.weight), lineHeight: '1.3' })
        d.textContent = text
        const node = d.firstChild!, r = document.createRange()
        const seg = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)]
        const starts: number[] = []
        let top = -Infinity, empty = false
        seg.forEach(({ segment, index }, i) => {
          if (segment === '\n') { if (empty) starts.push(i); empty = true; return } // an empty line between two breaks
          r.setStart(node, index); r.setEnd(node, index + segment.length)
          const rect = [...r.getClientRects()].find((q) => q.width > 0)
          if (!rect || segment === ' ') return
          if (rect.top > top + 1) { starts.push(i); top = rect.top }
          empty = false
        })
        return starts
      }, { text, width, f })
      cases++
      if (JSON.stringify(ours) !== JSON.stringify(chrome)) mismatches.push(`${width}px ${f.size}/${f.weight} "${text.slice(0, 30)}…": ours ${ours} chrome ${chrome}`)
    }
    console.info(`line-break parity: ${cases - mismatches.length}/${cases} identical`)
    expect(mismatches).toEqual([])
    await page.close()
  }, 300_000) // ~72 round trips to Chromium; slow when the machine is busy
})

import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderSVG, boxAt } from '../src/render-svg'
import { index } from '../src/layout'
import { column, group, production, rect, sequence, text, type, wait } from '../src/author'
import { theme } from '../src/props'

const MSG = 'Hi Maya, thanks for applying to the Senior Product Designer role. Your portfolio stood out to the team — are you free for a 30-minute call this week?'
const find = (c: ReturnType<typeof compile>, suffix: string) => [...index(c.scene).values()].find((n) => n.id === suffix || n.id.endsWith(`.${suffix}`))!

describe('wrapped text in layout', () => {
  const src = production({ size: [800, 600], fonts: INTER, script: wait(10), stage: column({ gap: 10, pad: 20 },
    text({ id: 'free', text: MSG, maxWidth: 300, font: { size: 16 } }),
    text({ id: 'short', text: 'Thanks!', maxWidth: 300, font: { size: 16 } }),
    text({ id: 'clamp', text: MSG, width: 300, maxLines: 2, font: { size: 16 } }),
    text({ id: 'mid', text: 'Centred\nlines', maxWidth: 300, textAlign: 'center', font: { size: 16, lineHeight: 1.5 } })) })
  const c = assertValid(compile(src, { baseDir }))
  it('height follows the line count; maxWidth shrinks to fit a short text', () => {
    expect(c.diagnostics).toEqual([])
    const free = find(c, 'free'), short = find(c, 'short')
    const lines = breakLines(free.graphemes!, free.advances!, 300).length
    expect(lines).toBeGreaterThan(3)
    expect(free.box.h).toBeCloseTo(lines * 16 * 1.3, 2)
    expect(free.box.w).toBe(300)
    expect(short.box.w).toBeLessThan(80)
  })
  it('maxLines clamps with an ellipsis that fits', () => {
    const cl = find(c, 'clamp')
    expect(cl.box.h).toBeCloseTo(2 * 16 * 1.3, 2)
    expect(cl.graphemes!.at(-1)).toBe('…')
    expect(breakLines(cl.graphemes!, cl.advances!, 300).length).toBe(2)
  })
  it('renders one <text> per line, aligned', () => {
    const svg = renderSVG(c, evaluate(c, 10))
    const mid = find(c, 'mid')
    const runs = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>(Centred|lines)<\/text>/g)]
    expect(runs.map((r) => r[3])).toEqual(['Centred', 'lines'])
    expect(+runs[1][2] - +runs[0][2]).toBeCloseTo(24, 2) // line height 1.5 × 16
    for (const r of runs) { // each line centred in the box
      const w = m.advances(graphemes(r[3]), { size: 16 }).at(-1)!
      expect(+r[1] - mid.box.x).toBeCloseTo((mid.box.w - w) / 2, 1)
    }
  })
})

describe('typing into a wrapping composer', () => {
  const composer = column({ id: 'composer', kind: 'rect', width: 360, pad: 12, fill: theme.surface, radius: 12 },
    group({ id: 'input', width: 336 },
      text({ id: 'query', text: '', width: 336, font: { size: 15, lineHeight: 1.4 } }),
      rect({ id: 'caret', x: 1, y: 0, width: 2, height: 18, opacity: 1 })))
  const src = production({ size: [800, 600], fonts: INTER, tail: 300, stage: column({ pad: 40 }, composer, rect({ id: 'below', width: 360, height: 40 })),
    script: sequence(wait(100), type('composer.input.query', MSG, { interval: 30 })) })
  const c = assertValid(compile(src, { baseDir }))
  const q = find(c, 'query')
  const lines = breakLines(q.graphemes!, q.advances!, 336)
  it('compiles cleanly; the composer and what sits below it grow line by line', () => {
    expect(c.diagnostics).toEqual([])
    expect(lines.length).toBeGreaterThanOrEqual(3)
    const h = (t: number) => boxAt(find(c, 'composer'), evaluate(c, t).values).h
    const y = (t: number) => boxAt(find(c, 'below'), evaluate(c, t).values).y
    expect(h(c.duration) - h(0)).toBeCloseTo((lines.length - 1) * 15 * 1.4, 1)
    expect(y(c.duration) - y(0)).toBeCloseTo((lines.length - 1) * 15 * 1.4, 1)
    // smooth: sampled every 10 ms the height never jumps by more than a few px
    let jump = 0
    for (let t = 0; t < c.duration; t += 10) jump = Math.max(jump, Math.abs(h(t + 10) - h(t)))
    expect(jump).toBeLessThan(5)
  })
  it('the caret follows onto each new line; a half-typed word wraps when it overflows, as in a browser', () => {
    const caret = find(c, 'caret').id
    const tyEnd = evaluate(c, c.duration).values[`${caret}:ty`] as number
    expect(tyEnd).toBeCloseTo((lines.length - 1) * 15 * 1.4, 2)
    // at every typed prefix, the rendered lines equal breaking that prefix
    const seg = c.tracks[`${q.id}:chars`].segments
    for (const s of seg.filter((_, i) => i % 7 === 0)) {
      const shown = q.graphemes!.slice(0, s.to as number)
      const want = breakLines(shown, q.advances!, 336).filter(([a, b]) => b > a).length
      const svg = renderSVG(c, evaluate(c, s.t0))
      const got = [...svg.matchAll(new RegExp(`<g id="${q.id.replace(/\./g, '\\.')}"[^>]*>(.*?)</g>`, 'g'))][0][1].match(/<text /g)?.length ?? 0
      expect(got).toBe(want)
    }
  })
})
