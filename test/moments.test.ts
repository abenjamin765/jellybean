// Engine features added while making the Little Moments series (one block per film's retrospective).
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderSVG } from '../src/render-svg'
import { renderAudio } from '../src/audio'
import { at, cursor, group, parallel, production, rect, sequence, set, sound, text, wait } from '../src/author'
import { INTER } from '../src/props'

const film = (script: Parameters<typeof production>[0]['script'], stage = group({ id: 'g' }, rect({ id: 'r', x: 10, y: 10, width: 50, height: 50, fill: '#f00', blur: 4 }), text({ id: 'clock', x: 10, y: 80, text: '3:01', font: { size: 20 } }))) =>
  compile(production({ size: [200, 120], fps: 30, fonts: INTER, stage, script }), { baseDir: '.' })

describe('after 01 (The perfect transition)', () => {
  it('blur: a node is drawn through a gaussian filter, and the blur animates', () => {
    const c = film(set('r', 'blur', 20, { duration: 1000, ease: 'linear' }))
    expect(c.diagnostics).toEqual([])
    expect(renderSVG(c, evaluate(c, 0))).toContain('stdDeviation="4"')
    expect(renderSVG(c, evaluate(c, 500))).toContain('stdDeviation="12"')
  })
  it("set(t, 'text', s) swaps a text's string at that moment", () => {
    const c = film(sequence2())
    expect(renderSVG(c, evaluate(c, 100))).toContain('>3:01<')
    expect(renderSVG(c, evaluate(c, 600))).toContain('>3:02<')
  })
  it('at(ms, a, b) starts a and b together at ms', () => {
    const c = film(parallel(at(300, set('r', 'opacity', 0, { duration: 200 }), set('r', 'tx', 50, { duration: 200 }))))
    expect(c.tracks['r:opacity'].segments[0].t0).toBe(300)
    expect(c.tracks['r:tx'].segments[0].t0).toBe(300)
  })
  it('keys: a soft piano voice, deterministic', () => {
    const c = film(parallel(sound({ voice: 'keys', note: 7 }), wait(500)))
    const a = renderAudio(c), b = renderAudio(c)
    expect(a).toEqual(b)
    expect(Math.max(...a.subarray(0, 4800).map(Math.abs))).toBeGreaterThan(0.1)
  })
  it('the stage root names itself in the error', () => {
    const c = compile(production({ size: [100, 100], fonts: INTER, stage: group({ id: 'world' }, rect({ id: 'r', width: 10, height: 10 })), script: set('world', 'opacity', 0) }), { baseDir: '.' })
    expect(c.diagnostics[0].message).toMatch(/root of the stage/)
  })
})
function sequence2() { return parallel(at(500, set('clock', 'text', '3:02')), wait(800)) }

describe('after 01, part 2', () => {
  it("set: width is an alias of the box width; an unknown prop is an error, not a silent no-op", () => {
    const ok = film(set('r', 'width', 120, { duration: 300 }))
    expect(ok.tracks['r:bw'].segments[0].to).toBe(120)
    const bad = film(set('r', 'colour', '#000'))
    expect(bad.diagnostics.map((d) => d.code)).toContain('set-prop')
  })
})

describe('after 02 (The world unfolds)', () => {
  it('pathLength measures lines, curves and closes', async () => {
    const { pathLength } = await import('../src/pathlen')
    expect(pathLength('M0 0H100V50')).toBeCloseTo(150)
    expect(pathLength('M0 0l30 40z')).toBeCloseTo(100)
    expect(pathLength('M0 0C0 0 100 0 100 0')).toBeCloseTo(100, 0)
  })
  it('trace: a path draws on through a dash the length of the drawn part', async () => {
    const { path: p, trace } = await import('../src/author')
    const c = film(trace('line', { duration: 1000, ease: 'linear' }), group({ id: 'g' }, p({ id: 'line', x: 0, y: 0, width: 100, height: 10, d: 'M0 5H100', stroke: '#000' })))
    expect(c.diagnostics).toEqual([])
    expect(renderSVG(c, evaluate(c, 0))).not.toContain('d="M0 5H100"')
    expect(renderSVG(c, evaluate(c, 500))).toContain('stroke-dasharray="50 101"')
    expect(renderSVG(c, evaluate(c, 1000))).not.toContain('stroke-dasharray')
  })
})

describe('after 03 (Follow your curiosity)', () => {
  it('order: a sibling with a higher order is drawn on top, and order can change over time', () => {
    const c = film(parallel(at(500, set('a', 'order', 1))), group({ id: 'g' }, rect({ id: 'a', width: 10, height: 10, fill: '#f00' }), rect({ id: 'b', width: 10, height: 10, fill: '#00f' })))
    const s0 = renderSVG(c, evaluate(c, 0)), s1 = renderSVG(c, evaluate(c, 600))
    expect(s0.indexOf('#f00')).toBeLessThan(s0.indexOf('#00f'))
    expect(s1.indexOf('#f00')).toBeGreaterThan(s1.indexOf('#00f'))
  })
  it('a camera cue can take over a camera move that is still running', async () => {
    const { camera } = await import('../src/author')
    const c = film(parallel(camera.fit('r', { duration: 1000 }), at(500, camera.fit('clock', { duration: 800 }))))
    expect(c.diagnostics.filter((d) => d.code === 'conflict')).toEqual([])
    const z = c.tracks['camera:zoom'].segments[1]
    expect(z.from).not.toBe(c.tracks['camera:zoom'].segments[0].to) // it starts from mid-move, not from where the first move would have landed
  })
})

describe('after 04 (Better together)', () => {
  it('named cursors: each its own actor, moved and clicked with who, drawn with its colour and name', async () => {
    const { cursor, column, production: prod } = await import('../src/author')
    const c = compile(prod({ size: [400, 300], fps: 30, fonts: INTER, cursors: { mika: { color: '#12a594', start: [10, 10] }, jo: { color: '#e8930c', label: 'Jo' } },
      stage: column({ id: 'col', pad: 20, gap: 20 }, rect({ id: 'a', width: 60, height: 30, fill: '#ddd' }), rect({ id: 'b', width: 60, height: 30, fill: '#ddd' })),
      script: parallel(cursor.show({ who: 'mika' }), cursor.click('a', { who: 'mika' }), cursor.show({ who: 'jo' }), cursor.move('b', { who: 'jo' })) }), { baseDir: '.' })
    expect(c.diagnostics).toEqual([])
    expect(c.tracks['cursor.mika:x']).toBeDefined()
    expect(c.tracks['cursor.jo:y']).toBeDefined()
    expect(c.tracks['cursor:x']).toBeUndefined() // the main cursor didn't move
    const svg = renderSVG(c, evaluate(c, c.duration))
    expect(svg).toContain('fill="#12a594"')
    expect(svg).toContain('>mika<')
    expect(svg).toContain('>Jo<')
  })
  it('an unknown cursor name is an error', async () => {
    const { cursor } = await import('../src/author')
    expect(film(cursor.move('r', { who: 'nobody' })).diagnostics.map((d) => d.code)).toContain('unknown-cursor')
  })
})

describe('after 05 (A thousand little memories)', () => {
  it('text and paths wholly outside the frame are not drawn (keeps translucent groups small for resvg)', () => {
    const c = film(set('camera', 'zoom', 8), group({ id: 'g' }, text({ id: 'far', x: 5000, y: 5000, text: 'far away', font: { size: 20 } }), rect({ id: 'r', x: 90, y: 50, width: 20, height: 20, fill: '#f00' })))
    expect(renderSVG(c, evaluate(c, 0))).not.toContain('far away')
  })
})

describe('after 05, part 2', () => {
  it('camera zoom interpolates geometrically, and a pan made with it travels in step with the scale', () => {
    const c = film(parallel(set('camera', 'zoom', 4, { duration: 1000, ease: 'linear' }), set('camera', 'cx', 200, { duration: 1000, ease: 'linear' })))
    const v = evaluate(c, 500).values
    expect(v['camera:zoom']).toBeCloseTo(2) // √(1·4), not 2.5
    expect(v['camera:cx']).toBeCloseTo(100 + 100 * ((1 / 2 - 1) / (1 / 4 - 1)))
  })
})

describe('after 06 (Somewhere else)', () => {
  it('camera.fit with cover fills the frame with the target, cropping its longer side', async () => {
    const { camera } = await import('../src/author')
    const stage = group({ id: 'g' }, rect({ id: 'pic', x: 50, y: 30, width: 40, height: 40, fill: '#000' }))
    const fit = film(camera.fit('pic', { pad: 0, maxZoom: 10, duration: 0 }), stage), cover = film(camera.fit('pic', { pad: 0, cover: true, duration: 0 }), stage)
    expect(evaluate(fit, 10).values['camera:zoom']).toBeCloseTo(3) // 120 / 40: fits the height
    expect(evaluate(cover, 10).values['camera:zoom']).toBeCloseTo(5) // 200 / 40: fills the width
  })
})

describe('after 07 (Everything finds its place)', () => {
  it('set({ interrupt }) takes over a move still running, from wherever it is; without it, a conflict', () => {
    const r = rect({ id: 'r', x: 10, y: 10, width: 20, height: 20, fill: '#000' })
    const drift = set('r', 'tx', 100, { duration: 1000, ease: 'linear' })
    const late = (o: { interrupt?: boolean }) => film(parallel(drift, sequence(wait(500), set('r', 'tx', 0, { duration: 500, ease: 'linear', ...o }))), group({ id: 'g' }, r))
    expect(late({}).diagnostics.map((d) => d.code)).toContain('conflict')
    const c = late({ interrupt: true })
    expect(evaluate(c, 500).values['r:tx']).toBeCloseTo(50)
    expect(evaluate(c, 750).values['r:tx']).toBeCloseTo(37.5) // it leaves at the drift's speed (re-shoot)
    expect(evaluate(c, 1000).values['r:tx']).toBeCloseTo(0)
  })
})

describe('during 08 (That song)', () => {
  it('a sound with lp is muffled: less high-frequency energy than the same sound without', () => {
    const hf = (lp?: number) => { const pcm = renderAudio({ duration: 400, audio: [{ t: 0, voice: 'hat', gain: 1, wet: 0, ...(lp ? { lp } : {}) }] }); let e = 0; for (let i = 2; i < pcm.length; i += 2) e += (pcm[i] - pcm[i - 2]) ** 2; return e }
    expect(hf(800)).toBeLessThan(hf() * 0.2)
  })
})

describe('after 09 (One little victory)', () => {
  it('rotate turns a node about its centre, and animates', () => {
    const stage = group({ id: 'g' }, rect({ id: 'r', x: 10, y: 10, width: 20, height: 20, fill: '#000' }))
    const c = film(set('r', 'rotate', 90, { duration: 1000, ease: 'linear' }), stage)
    expect(evaluate(c, 500).values['r:rotate']).toBeCloseTo(45)
    expect(renderSVG(c, evaluate(c, 500))).toContain('translate(20 20) rotate(45) translate(-20 -20)')
  })
})

describe('after 09, part 2', () => {
  it('a target may leave out the groups in between, when that is unambiguous', () => {
    const stage = group({ id: 'g' }, group({ id: 'page' }, group({ id: 'bank' }, rect({ id: 'cafe', x: 0, y: 0, width: 10, height: 10 }))), group({ id: 'other' }, rect({ id: 'cafe', x: 0, y: 0, width: 10, height: 10 })))
    const c = film(set('page.cafe', 'tx', 5), stage)
    expect(c.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    expect(evaluate(c, 10).values['page.bank.cafe:tx']).toBe(5)
    expect(film(set('cafe', 'tx', 5), stage).diagnostics.map((d) => d.code)).toContain('ambiguous-target')
  })
})

describe('during 10 (A little more curious)', () => {
  it('each letter of a text is addressable as .c{index}, at its place in the line', () => {
    const c = film(set('clock.c2', 'ty', 10))
    expect(c.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    expect(evaluate(c, 10).values['clock.c2:ty']).toBe(10)
    const svg = renderSVG(c, evaluate(c, 10))
    expect(svg).toContain('>0</text>')
    expect(svg).not.toContain('3:01')
  })
})

describe('after 10 (A little more curious)', () => {
  it('fills can be gradients, drawn as SVG gradients, and two alike gradients tween stop by stop', () => {
    const stage = group({ id: 'g' }, rect({ id: 'sky', x: 0, y: 0, width: 200, height: 120, fill: 'linear(180deg, #000000, #ffffff)' }))
    const c = film(set('sky', 'fill', 'linear(180deg, #ff0000, #ffffff)', { duration: 1000, ease: 'linear' }), stage)
    expect(c.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    expect(evaluate(c, 500).values['sky:fill']).toBe('linear(180deg, #800000 0%, #ffffff 100%)')
    const svg = renderSVG(c, evaluate(c, 0))
    expect(svg).toContain('<linearGradient id="gr-sky-f" gradientUnits="userSpaceOnUse" x1="100" y1="0" x2="100" y2="120">')
    expect(svg).toContain('fill="url(#gr-sky-f)"')
  })
})

describe('during 11 (Done)', () => {
  it("a rect's shadow animates (shadowY, shadowBlur, shadowOpacity), even from none", () => {
    const stage = group({ id: 'g' }, rect({ id: 'card', x: 20, y: 20, width: 60, height: 40, fill: '#fff' }))
    const c = film(parallel(set('card', 'shadowOpacity', 0.4, { duration: 1000, ease: 'linear' }), set('card', 'shadowY', 20, { duration: 1000, ease: 'linear' }), set('card', 'shadowBlur', 30, { duration: 1000, ease: 'linear' })), stage)
    expect(renderSVG(c, evaluate(c, 0))).not.toContain('feDropShadow')
    expect(renderSVG(c, evaluate(c, 500))).toContain('<feDropShadow dx="0" dy="10" stdDeviation="7.5" flood-color="#000000" flood-opacity="0.2"/>')
  })
})

describe('after 11 (Done)', () => {
  it('a rect far larger than the frame is drawn trimmed to the frame (keeps resvg from panicking), gradient unchanged', () => {
    const stage = group({ id: 'g' }, group({ id: 'w', opacity: 0.5 }, rect({ id: 'bg', x: -5000, y: -5000, width: 10200, height: 10120, fill: 'linear(90deg, #000000, #ffffff)' })))
    const svg = renderSVG(film(set('camera', 'zoom', 1.5), stage), evaluate(film(set('camera', 'zoom', 1.5), stage), 10))
    const m = /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*fill="url\(#gr-w\.bg-f\)"/.exec(svg)!
    expect(Number(m[3])).toBeLessThan(400)
    expect(svg).toContain('x1="-5000" y1="60" x2="5200" y2="60"')
  })
})

describe('after 11, part 2', () => {
  it('a key used twice in a morph is an error', async () => {
    const { column, morph } = await import('../src/author')
    const side = (id: string) => column({ id, x: 0, y: 0, ...(id === 'b' ? { hidden: true } : {}) }, column({ key: 'one' }, rect({ key: 'title', width: 10, height: 10 })), column({ key: 'two' }, rect({ key: 'title', width: 10, height: 10 })))
    const c = film(morph('a', 'b'), group({ id: 'g' }, side('a'), side('b')))
    expect(c.diagnostics.map((d) => d.code)).toContain('duplicate-key')
  })
})

describe('re-shoot: hand-offs and holding on', () => {
  it('cursor.hold: the cursor goes wherever the held node goes, and is let go where it ended', () => {
    const c = film(parallel(at(0, cursor.move('r', { duration: 300 })), at(400, cursor.hold('r', 1000), set('r', 'tx', 100, { duration: 1000, ease: 'inOut' }), set('r', 'ty', 20, { duration: 1000 })), wait(1600)))
    expect(c.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    for (const t of [400, 700, 1100]) {
      const f = evaluate(c, t)
      expect(f.values['cursor:x']).toBeCloseTo(35 + (f.values['r:tx'] as number), 3)
      expect(f.values['cursor:y']).toBeCloseTo(35 + (f.values['r:ty'] as number), 3)
    }
    expect(evaluate(c, 1500).values['cursor:x']).toBeCloseTo(135, 3)
  })
  it('an interrupting move leaves at the speed of the one it took over', () => {
    const c = film(parallel(at(0, set('r', 'tx', 200, { duration: 1000, ease: 'linear' })), at(500, set('r', 'tx', 0, { duration: 1000, ease: 'inOut', interrupt: true }))))
    const x = (t: number) => evaluate(c, t).values['r:tx'] as number
    expect((x(510) - x(500)) / 10).toBeCloseTo(0.2, 1) // still 0.2 px/ms, not from rest
    expect(x(1500)).toBe(0)
  })
})
