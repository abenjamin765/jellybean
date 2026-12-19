// Text score: performance instructions aligned to words (after the "Text Performance Layer" idea). The text is
// the script and stays plain, readable text with or without a score; the score only changes how it is performed:
// when each word arrives (reveal by word) or how each character is typed. Pure: compile turns it into tracks.
import type { Ms, Prosody, ScoreCue, ScoreMark } from './model'

export const SCORE_CUES = ['hold', 'rest', 'rush', 'stress', 'soften', 'reveal', 'enter'] as const satisfies readonly ScoreCue[]
export const DEFAULT_PROSODY: Required<Prosody> = { hold: 420, rest: 300, rush: 0.5, stress: 1.6, punctuation: 0 }

/** Whitespace-separated words as [start, end) grapheme spans. Word i is token `w{i}`. */
export function wordSpans(gs: string[]): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < gs.length; ) {
    if (/\s/.test(gs[i])) { i++; continue }
    let j = i
    while (j < gs.length && !/\s/.test(gs[j])) j++
    out.push([i, j]); i = j
  }
  return out
}

/** What the score asks of each word. `group`: words of one `reveal` mark arrive together. */
export interface WordPerf { rest: Ms; hold: Ms; rush: boolean; stress: boolean; soften: boolean; group?: number; enter?: 'below' | 'fade' | 'scale' }

/**
 * Resolve marks against the text. A mark's `at` is a word ("never"; "never#2" for its second occurrence; matched
 * ignoring case and surrounding punctuation), a word index, or an inclusive [from, to] range of either.
 */
export function perform(gs: string[], marks: ScoreMark[] = [], prosody: Required<Prosody>, problem: (code: string, message: string) => void): WordPerf[] {
  const spans = wordSpans(gs)
  const words = spans.map(([s, e]) => gs.slice(s, e).join(''))
  const bare = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
  const perf: WordPerf[] = words.map((w) => ({ rest: 0, hold: 0, rush: false, stress: false, soften: false }))
  const find = (ref: string | number): number | undefined => {
    if (typeof ref === 'number') return ref >= 0 && ref < words.length ? ref : undefined
    const [w, nth = '1'] = ref.split('#')
    const hits = words.flatMap((x, i) => (bare(x) === bare(w) ? [i] : []))
    return hits[+nth - 1]
  }
  marks.forEach((mark, m) => {
    const [a, b] = Array.isArray(mark.at) ? mark.at : [mark.at, mark.at]
    const from = find(a), to = find(b)
    if (from === undefined || to === undefined) return problem('score-token', `score mark ${m}: no word ${JSON.stringify(from === undefined ? a : b)} in "${words.join(' ')}"`)
    if (to < from) return problem('score-token', `score mark ${m}: range ends before it starts`)
    for (const cue of mark.cues) {
      if (!(SCORE_CUES as readonly string[]).includes(cue)) { problem('score-cue', `score mark ${m}: unknown cue "${cue}" (have: ${SCORE_CUES.join(', ')})`); continue }
      for (let i: number = from; i <= to; i++) {
        const p = perf[i]
        if (cue === 'rest' && i === from) p.rest += mark.ms ?? prosody.rest // a pause before the range
        if (cue === 'hold' && i === to) p.hold += mark.ms ?? prosody.hold // a dwell after it
        if (cue === 'rush') p.rush = true
        if (cue === 'stress') p.stress = true
        if (cue === 'soften') p.soften = true
        if (cue === 'reveal') p.group = m
        if (cue === 'enter') p.enter = mark.enter ?? 'below'
      }
    }
  })
  if (prosody.punctuation) words.forEach((w, i) => { // natural pauses after sentences (full) and clauses (half)
    if (/[.?!…]["'’”)]*$/.test(w)) perf[i].hold += prosody.punctuation
    else if (/[,;:—–]["'’”)]*$/.test(w)) perf[i].hold += prosody.punctuation / 2
  })
  return perf
}

/** Reveal by word: when each word starts. Base gap `stagger`; rush shortens it, reveal groups share a start. */
export function revealStarts(perf: WordPerf[], t: Ms, stagger: Ms, prosody: Required<Prosody>): Ms[] {
  let at = t
  return perf.map((p, i) => {
    if (i > 0) {
      const q = perf[i - 1]
      const together = p.group !== undefined && p.group === q.group
      at += (together ? 0 : stagger * (p.rush && q.rush ? prosody.rush : 1)) + q.hold
    }
    at += p.rest
    return at
  })
}

/** Typing: the pause before each character (index i), given the jittered base interval for it. */
export function typingDelay(perf: WordPerf[], spans: [number, number][], i: number, base: Ms, prosody: Required<Prosody>): Ms {
  const w = spans.findIndex(([s, e]) => i >= s && i < e)
  const prevWord = w >= 0 ? w - 1 : spans.filter(([, e]) => e <= i).length - 1
  const p = w >= 0 ? perf[w] : undefined
  const a = perf[prevWord], b = perf[prevWord + 1] // a space between words belongs to a range that spans both
  let d = base
  if (p ? p.rush : a?.rush && b?.rush) d *= prosody.rush
  if (p?.stress) d *= prosody.stress
  if (p ? p.group !== undefined && i > spans[w][0] : a?.group !== undefined && a?.group === b?.group) d = 0 // a revealed range lands at once (autocomplete, paste)
  // the first character after a word ends (usually its space) carries that word's hold; a word's first carries its rest
  if (prevWord >= 0 && spans[prevWord][1] === i) d += perf[prevWord].hold
  if (p && spans[w][0] === i) d += p.rest
  return d
}
