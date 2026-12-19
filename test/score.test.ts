// Text score: performance marks on words, compiled into the same explicit tracks. First case: a recruiter
// message typed with hesitations, bursts and a pause before send (LinkedIn film style).
import { describe, expect, it } from 'vitest'
import { compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { renderSVG } from '../src/render-svg'
import { camera, column, cursor, group, production, rect, reveal, sequence, text, type, wait } from '../src/author'
import { INTER, theme } from '../src/props'
import { DIRECTIONS } from '../src/direction'
import type { ScoreMark } from '../src/model'

const MSG = 'Hi Maya, thanks for applying! Your portfolio stood out to the team. Are you free for a quick call this week?'
const composer = column({ id: 'composer', kind: 'rect', width: 380, pad: 12, fill: theme.surface, radius: 12 },
  group({ id: 'input', width: 356 },
    text({ id: 'query', text: '', width: 356, font: { size: 15, lineHeight: 1.4 } }),
    rect({ id: 'caret', x: 1, y: 0, width: 2, height: 18 })))
const send = rect({ id: 'send', width: 80, height: 32, radius: 16, fill: theme.accent })
const RECRUITER: ScoreMark[] = [
  { at: 'Your', cues: ['rest'], ms: 650 }, //               thinks before the compliment
  { at: ['stood', 'team.'], cues: ['rush'] }, //           then it comes out in a burst
  { at: 'quick', cues: ['stress'] }, //                   chooses the word carefully
  { at: 'week?', cues: ['hold'], ms: 900 }, //            reads it over before sending
]
const typed = (score?: ScoreMark[], direction?: any) => compile(production({ size: [800, 400], fonts: INTER, tail: 400, direction,
  stage: column({ pad: 30, gap: 12 }, composer, send),
  script: sequence(wait(200), type('composer.input.query', MSG, { interval: 45, score }), cursor.click('send')) }), { baseDir: '.' })
const charTimes = (c: ReturnType<typeof compile>) => c.tracks['composer.input.query:chars'].segments.map((s) => s.t0)
const wordAt = (w: string) => MSG.indexOf(w) // grapheme index == string index here (ASCII)

describe('typing with a score', () => {
  const plain = typed(), scored = typed(RECRUITER)
  const P = charTimes(plain), S = charTimes(scored)
  const gap = (T: number[], i: number) => T[i] - T[i - 1]
  it('compiles cleanly; same characters, same jitter outside the marks', () => {
    expect(scored.diagnostics).toEqual([])
    expect(S.length).toBe(P.length)
    const i = wordAt('thanks') + 2
    expect(gap(S, i)).toBeCloseTo(gap(P, i), 6) // unmarked: identical
  })
  it('rest: a hesitation before "Your"', () => expect(gap(S, wordAt('Your')) - gap(P, wordAt('Your'))).toBeCloseTo(650, 6))
  it('rush: "stood out to the team." comes out about twice as fast', () => {
    const span = (T: number[]) => T[wordAt('team.') + 4] - T[wordAt('stood')]
    expect(span(S) / span(P)).toBeCloseTo(0.5, 1)
  })
  it('stress: "quick" is typed deliberately', () => {
    const span = (T: number[]) => T[wordAt('quick') + 4] - T[wordAt('quick')]
    expect(span(S) / span(P)).toBeCloseTo(1.6, 1)
  })
  it('hold on the last word: the pause before send', () => {
    const clickAt = (c: ReturnType<typeof compile>) => c.cues.find((q) => q.action === 'click')!.t0
    expect(clickAt(scored) - S.at(-1)!).toBeCloseTo(clickAt(plain) - P.at(-1)! + 900, 6)
  })
  it('no score, or an empty one, compiles exactly as before', () => expect(JSON.stringify(typed([]).tracks)).toBe(JSON.stringify(plain.tracks)))
  it('direction presets supply the amounts', () => {
    const a = typed([{ at: 'Your', cues: ['rest'] }], 'tutorial'), b = typed(undefined, 'tutorial')
    const i = wordAt('Your'), k = 1.3 // tutorial tempo scales every time
    expect((gap(charTimes(a), i) - gap(charTimes(b), i)) / k).toBeCloseTo(DIRECTIONS.tutorial.prosody.rest, 6)
  })
  it('punctuation prosody pauses after sentences without any marks', () => {
    const c = typed(undefined, { ...DIRECTIONS.commercial, tempo: 1, prosody: { ...DIRECTIONS.commercial.prosody, punctuation: 300 } })
    const d = typed(undefined, { ...DIRECTIONS.commercial, tempo: 1 })
    const i = wordAt('Your') - 1 // the space after "applying!"
    expect(gap(charTimes(c), i) - gap(charTimes(d), i)).toBeCloseTo(300, 6)
    const j = wordAt('thanks') - 1 // after "Maya," (half)
    expect(gap(charTimes(c), j) - gap(charTimes(d), j)).toBeCloseTo(150, 6)
  })
  it('the composer still grows line by line, and the final text is the plain message', () => {
    const svg = renderSVG(scored, evaluate(scored, scored.duration))
    const shown = [...svg.matchAll(/xml:space="preserve">([^<]*)<\/text>/g)].map((m) => m[1]).join(' ')
    expect(shown).toBe(MSG)
  })
})

describe('reveal with a score', () => {
  const HEAD = 'You never have to chase a recruiter again.'
  const film = (score?: ScoreMark[]) => compile(production({ size: [1000, 300], fonts: INTER, tail: 400,
    stage: column({ pad: 40 }, text({ id: 'head', text: HEAD, font: { size: 44, weight: 700 }, score })),
    script: reveal('head', { by: 'word' }) }), { baseDir: '.' })
  const start = (c: ReturnType<typeof compile>, w: number) => c.tracks[`head.w${w}:opacity`].segments[0].t0
  const plain = film()
  const scored = film([
    { at: 'never', cues: ['rest', 'stress', 'hold'] },
    { at: ['have', 'chase'], cues: ['rush'] },
    { at: ['a', 'recruiter'], cues: ['reveal'] },
    { at: 'again.', cues: ['soften'] },
  ])
  it('compiles cleanly; words keep token ids w0…w7', () => {
    expect(scored.diagnostics).toEqual([])
    expect(Object.keys(scored.tracks).filter((k) => k.endsWith(':opacity')).length).toBe(8)
  })
  it('rest before and hold after the stressed word; rush tightens; reveal groups arrive together', () => {
    const P = (w: number) => start(plain, w), S = (w: number) => start(scored, w)
    expect(S(1) - S(0)).toBeCloseTo(P(1) - P(0) + 300, 6) // rest (default prosody)
    expect(S(2) - S(1)).toBeCloseTo(P(2) - P(1) + 420, 6) // hold
    expect(S(3) - S(2)).toBeCloseTo((P(3) - P(2)) * 0.5, 6) // rush
    expect(S(6)).toBe(S(5)) // "a recruiter" together
  })
  it('stress overshoots in scale and settles; soften settles lighter but readable', () => {
    const v = (t: number) => evaluate(scored, t).values
    const s0 = start(scored, 1)
    expect(v(s0 + 0.5 * 520 * 1.25)['head.w1:scale']).toBeCloseTo(1.08, 2)
    expect(v(scored.duration)['head.w1:scale']).toBe(1)
    expect(v(scored.duration)['head.w7:opacity']).toBe(0.72)
  })
  it('the poster (what reduced motion shows) is the whole headline, as plain words', () => {
    const svg = renderSVG(scored, evaluate(scored, scored.poster))
    expect([...svg.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]).join(' ')).toBe(HEAD)
    expect(evaluate(scored, scored.poster).values['head.w0:opacity']).toBe(1)
  })
  it('word tokens are targets before any reveal', () => {
    const c = compile(production({ size: [1000, 300], fonts: INTER, stage: column({ pad: 40 }, text({ id: 'head', text: HEAD, font: { size: 44, weight: 700 } })),
      script: camera.fit('head.w4') }), { baseDir: '.' })
    expect(c.diagnostics).toEqual([])
    expect(c.tracks['camera:zoom']).toBeDefined()
  })
  it('validates marks: unknown word, unknown cue, cues that do nothing in typing', () => {
    expect(film([{ at: 'nope', cues: ['stress'] }]).diagnostics.map((d) => d.code)).toEqual(['score-token'])
    expect(film([{ at: 'never', cues: ['shout' as any] }]).diagnostics.map((d) => d.code)).toEqual(['score-cue'])
    expect(film([{ at: ['chase', 'never'], cues: ['rush'] }]).diagnostics.map((d) => d.code)).toEqual(['score-token'])
    expect(typed([{ at: 'Your', cues: ['enter'] }]).diagnostics.map((d) => d.code)).toEqual(['score-ignored'])
    expect(film([{ at: 'never#2', cues: ['stress'] }]).diagnostics.map((d) => d.code)).toEqual(['score-token'])
  })
})
