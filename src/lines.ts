// Line breaking for wrapped text, shared by layout (heights, targets, camera) and the renderer (each frame
// wraps the characters shown so far, so a half-typed word moves to the next line when it overflows, as in a
// browser). Pure and DOM-free: same input, same lines, everywhere.
//
// Behaves like CSS `white-space: pre-line` + `overflow-wrap: normal` in Latin text: break opportunities after a
// run of spaces and after a hyphen or dash; '\n' forces a break; spaces at a break hang (take no width); a
// word longer than the line overflows rather than breaking. Not handled: CJK (break anywhere), bidi, hyphenation.

export interface Wrap { width: number; lineHeight: number; align?: 'start' | 'center' | 'end'; maxLines?: number }

const SPACE = /^[ \t]$/
const DASH = /^[-‐–—]$/

/** Lines as [start, end) grapheme ranges of `gs`; `adv` are prefix advances (adv[i] = width of gs[0..i)). */
export function breakLines(gs: string[], adv: number[], width: number): [number, number][] {
  const lines: [number, number][] = []
  let start = 0, opp = -1 // opp: where the next line would start if we broke at the last opportunity
  for (let i = 0; i < gs.length; i++) {
    const g = gs[i]
    if (g === '\n') { lines.push([start, i + 1]); start = i + 1; opp = -1; continue }
    if (!SPACE.test(g) && adv[i + 1] - adv[start] > width + 0.01 && opp > start) {
      lines.push([start, opp]); start = opp; opp = -1
    }
    if (SPACE.test(g) && i + 1 < gs.length && !SPACE.test(gs[i + 1])) opp = i + 1
    else if (DASH.test(g) && i > start && !SPACE.test(gs[i - 1]) && i + 1 < gs.length && !SPACE.test(gs[i + 1])) opp = i + 1
  }
  lines.push([start, gs.length])
  return lines
}

/** End of a line's visible graphemes (trailing spaces and the newline hang). */
export function visibleEnd(gs: string[], s: number, e: number) {
  while (e > s && (SPACE.test(gs[e - 1]) || gs[e - 1] === '\n')) e--
  return e
}

/** Horizontal offset of a line inside a box of width `boxW`. */
export const alignOffset = (align: Wrap['align'], boxW: number, lineW: number) =>
  align === 'center' ? (boxW - lineW) / 2 : align === 'end' ? boxW - lineW : 0
