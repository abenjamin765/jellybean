// Little Moments 01 — "The perfect transition" (a music-streaming moment). 12 s.
// One cover in the dark; its colour spills into the room; the next track arrives on the downbeat and the room
// changes colour with it. The music never stops. Covers, titles and artists are invented; the music is synthesized.
import { cursor, group, column, parallel, sequence, path, production, rect, row, set, sound, text, hide } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Node, Sound } from '../../src/model'
import { W, H, at, note, sign, signature } from './common'

const BG = '#09090b'
const S = 560 // cover size
const CX = W / 2, CY = 450

// ---- two invented covers, drawn from shapes ----------------------------------------------------------------
// "Low Tide": a low sun over banded water, warm.
const A = { sky: '#f3a46b', sun: '#ffe1a8', deep: '#c2463e', band: ['#e9785a', '#d45a48', '#b23d3b', '#8e2d38'], glow: ['#f08a5d', '#e2574c', '#f6c27a'] }
// "Glasshouse": overlapping panes of cool light.
const B = { base: '#1d2a6b', a: '#3fb6c9', b: '#7a62e8', c: '#c7f0ec', glow: ['#3c8fd6', '#6d55e0', '#3fc7c0'] }

const coverA = rect({ id: 'coverA', x: CX - S / 2, y: CY - S / 2, width: S, height: S, radius: 10, fill: A.sky, clip: true,
  shadow: { y: 30, blur: 80, color: '#000000', opacity: 0.55 } },
  rect({ x: S / 2 - 120, y: S / 2 - 170, width: 240, height: 240, radius: 120, fill: A.sun }),
  ...A.band.map((f, i) => rect({ x: 0, y: S / 2 + 10 + i * 66, width: S, height: 70, fill: f })),
  ...[0, 1, 2].map((i) => rect({ x: S / 2 - 90 + i * 30, y: S / 2 + 30 + i * 66, width: 180 - i * 60, height: 6, radius: 3, fill: A.sun, opacity: 0.55 - i * 0.15 })))

const coverB = rect({ id: 'coverB', x: CX - S / 2, y: CY - S / 2, width: S, height: S, radius: 10, fill: B.base, clip: true, opacity: 0,
  shadow: { y: 30, blur: 80, color: '#000000', opacity: 0.55 } },
  rect({ x: S / 2 - 260, y: S / 2 - 220, width: 330, height: 330, radius: 165, fill: B.a, opacity: 0.85 }),
  rect({ x: S / 2 - 60, y: S / 2 - 120, width: 330, height: 330, radius: 165, fill: B.b, opacity: 0.8 }),
  rect({ x: S / 2 - 170, y: S / 2 + 20, width: 250, height: 250, radius: 125, fill: B.c, opacity: 0.55 }),
  path({ x: 0, y: 0, width: S, height: S, d: `M0 ${S * 0.72} L${S} ${S * 0.38}`, stroke: '#ffffff', strokeWidth: 2, opacity: 0.5 }))

// The spill: soft fields of the cover's colours behind it, blurred far past its edges.
const glow = (id: string, cols: string[], opacity: number) => group({ id, opacity, blur: 120 },
  ...cols.map((f, i) => { const r = [420, 400, 360][i], ox = [-300, 300, 0][i], oy = [-80, 30, 200][i]
    return rect({ x: CX + ox - r, y: CY + oy - r, width: 2 * r, height: 2 * r, radius: r, fill: f, opacity: 0.55 }) }))
// A full-frame wash that tints the room itself.
const wash = (id: string, fill: string) => rect({ id, x: -400, y: -300, width: W + 800, height: H + 600, fill, opacity: 0 })

// ---- now playing ---------------------------------------------------------------------------------------------
const t = (id: string, s: string, size: number, weight: number, fill: string, o: Partial<Node> = {}) =>
  text({ id, text: s, font: { size, weight, letterSpacing: size > 30 ? -0.4 : 0.2 }, fill, ...o })
const meta = (id: string, title: string, artist: string, opacity = 1) => column({ id, x: CX - S / 2, y: CY + S / 2 + 46, gap: 8, opacity },
  t('title', title, 34, 600, '#f5f3ef'), t('artist', artist, 22, 500, '#f5f3ef', { opacity: 0.55 }))
const BAR = S
const player = group({ id: 'player' },
  meta('metaA', 'Low Tide', 'Marlowe Ash'), meta('metaB', 'Glasshouse', 'Ines Vale', 0),
  rect({ id: 'track', x: CX - S / 2, y: CY + S / 2 + 150, width: BAR, height: 4, radius: 2, fill: '#ffffff', opacity: 0.16 }),
  rect({ id: 'fill', x: CX - S / 2, y: CY + S / 2 + 150, width: 1, height: 4, radius: 2, fill: '#f5f3ef' }),
  rect({ id: 'knob', x: CX - S / 2 - 6, y: CY + S / 2 + 146, width: 12, height: 12, radius: 6, fill: '#f5f3ef', opacity: 0 }),
  row({ id: 'times', x: CX - S / 2, y: CY + S / 2 + 168, width: BAR },
    t('elapsed', '3:01', 16, 500, '#f5f3ef', { opacity: 0.45 }), group({ width: 'fill', height: 1 }), t('left', '3:12', 16, 500, '#f5f3ef', { opacity: 0.45 })),
  // the second track's clock (crossfaded in at the transition)
  row({ id: 'times2', x: CX - S / 2, y: CY + S / 2 + 168, width: BAR, opacity: 0 },
    t('elapsed2', '0:00', 16, 500, '#f5f3ef', { opacity: 0.45 }), group({ width: 'fill', height: 1 }), t('left2', '4:05', 16, 500, '#f5f3ef', { opacity: 0.45 })))

const stage = group({ id: 'stage' }, group({ id: 'world' }, wash('washA', '#2a1110'), wash('washB', '#0d1638'), glow('glowA', A.glow, 0), glow('glowB', B.glow, 0), coverA, coverB, player), signature('#f5f3ef', { y: H / 2 - 22 }))

// ---- the music ----------------------------------------------------------------------------------------------
// Track A: 90 BPM in D, warm and slow (pads, plucked thirds). Track B: 90 BPM in F, brighter (hats, a sub, a
// rising arpeggio). The mix crosses on the downbeat of bar 4 (8.0 s), and the picture crosses on the same beat.
const BEAT = 60000 / 90 // 666.7 ms
const b = (n: number) => Math.round(n * BEAT)
const PIANO = 'keys' as const
const music: Cue[] = []
const hit = (ms: number, s: Sound | Sound[]) => music.push(at(ms, sound(s)))
// A: from 0 to beat 12, fading over beats 10–12
for (let k = 0; k < 12; k++) {
  const g = k < 10 ? 1 : 1 - (k - 9) / 3.2
  if (k % 4 === 0) hit(b(k), [note('pad', -7, 0.9 * g, { ms: 3200 }), note('pad', -3, 0.7 * g, { ms: 3200 }), note('pad', 0, 0.6 * g, { ms: 3200 }), note('sub', -2, 0.7 * g, { ms: 2400 })])
  const mel = [5, 9, 12, 9, 7, 9, 5, 4, 5, 9, 12, 14][k]
  hit(b(k) + (k > 2 ? 0 : 0), note(PIANO, mel - 7, 0.55 * g, { pan: -0.15, wet: 0.45 }))
  if (k > 3) hit(b(k + 0.5), note(PIANO, mel - 2, 0.25 * g, { pan: 0.25, wet: 0.5 }))
}
// B: from beat 11 (pickup), full on the downbeat at beat 12
hit(b(11.5), note('swell', 0, 0.9, { ms: b(0.5) + 40 }))
for (let k = 12; k < 19; k++) {
  const g = k < 16 ? 1 : 1 - (k - 15) / 4.5
  if (k % 4 === 0) hit(b(k), [note('pad', -4, 0.85 * g, { ms: 3200 }), note('pad', 0, 0.7 * g, { ms: 3200 }), note('pad', 3, 0.6 * g, { ms: 3200 }), note('sub', 1, 0.8 * g, { ms: 2400 })])
  hit(b(k), note('kick', 0, (k % 2 ? 0.35 : 0.6) * g))
  hit(b(k + 0.5), note('hat', 0, 0.7 * g, { pan: 0.3 }))
  const arp = [8, 12, 15, 20][k % 4] + (k >= 16 ? 2 : 0)
  hit(b(k), note(PIANO, arp - 4, 0.5 * g, { pan: 0.2, wet: 0.4 }))
  hit(b(k + 0.5), note(PIANO, arp + 3, 0.3 * g, { pan: -0.25, wet: 0.45 }))
}
hit(b(18), note('bell', -4, 0.35, { wet: 0.6 }))

// ---- the picture --------------------------------------------------------------------------------------------
const X = b(12) // the transition's downbeat: 8000 ms
const progress = (from: number, to: number, w0: number, w1: number, startMs: number, ms: number) => [
  at(startMs, parallel(sequence(set('fill', 'width', w0), set('fill', 'width', w1, { duration: ms, ease: 'linear' })),
    sequence(set('knob', 'tx', w0), set('knob', 'tx', w1, { duration: ms, ease: 'linear' })))),
]
const picture = parallel(
  cursor.hide({ duration: 0 }), set('world', 'opacity', 0), set('coverA', 'scale', 0.94),
  // 0:00–0:02 a single cover in the dark; the music begins
  at(0, parallel(set('world', 'opacity', 1, { duration: 900, ease: 'out' }), set('coverA', 'scale', 1, { duration: 2600, ease: 'out' }))),
  // 0:02–0:05 closer; the colours spill past the edges; the bar advances quietly
  at(1800, parallel(set('camera', 'zoom', 1.12, { duration: 5200, ease: 'inOut' }), set('camera', 'cy', CY + 70, { duration: 5200, ease: 'inOut' }))),
  at(1700, parallel(set('glowA', 'opacity', 1, { duration: 3000, ease: 'out' }), set('washA', 'opacity', 1, { duration: 3400, ease: 'inOut' }), set('glowA', 'scale', 1.25, { duration: 5600, ease: 'out' }))),
  set('glowA', 'scale', 0.7),
  at(800, set('knob', 'opacity', 1, { duration: 500 })),
  ...progress(0, 0, BAR * 0.94, BAR - 1, 0, X - 1),
  // the clock: 3:01 → 3:12 as track A plays out (text swaps on the second)
  ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((s) => at(Math.round((s - 1) * X / 11), set('elapsed', 'text', `3:${String(s).padStart(2, '0')}`))),
  // 0:05–0:09 the next track arrives on the downbeat: cover, room and clock cross together
  at(X - 500, parallel(
    set('coverB', 'opacity', 1, { duration: 1000, ease: 'inOut' }), set('coverB', 'scale', 1.04), set('coverB', 'scale', 1, { duration: 2200, ease: 'out' }),
    set('coverA', 'opacity', 0, { duration: 1100, ease: 'inOut' }),
    set('glowB', 'scale', 0.9), set('glowB', 'opacity', 1, { duration: 1400, ease: 'inOut' }), set('glowB', 'scale', 1.3, { duration: 3200, ease: 'out' }),
    set('glowA', 'opacity', 0, { duration: 1400, ease: 'inOut' }),
    set('washB', 'opacity', 1, { duration: 1400, ease: 'inOut' }), set('washA', 'opacity', 0, { duration: 1400, ease: 'inOut' }),
    set('metaA', 'opacity', 0, { duration: 500 }), set('metaB', 'opacity', 1, { duration: 700 }), set('metaB', 'ty', 8), set('metaB', 'ty', 0, { duration: 700, ease: 'out' }),
    set('times', 'opacity', 0, { duration: 400 }), set('times2', 'opacity', 1, { duration: 600 }),
  )),
  ...progress(0, 0, 1, BAR * 0.016, X, b(7)),
  ...[1, 2, 3, 4].map((s) => at(X + s * 1000, set('elapsed2', 'text', `0:0${s}`))),
  // 0:09–0:12 the cover recedes; the composition settles; the signature
  at(9100, parallel(set('camera', 'zoom', 0.94, { duration: 2400, ease: 'inOut' }), set('camera', 'cy', CY + 40, { duration: 2400, ease: 'inOut' }))),
  at(9900, parallel(set('coverB', 'scale', 0.82, { duration: 1300, ease: 'inOut' }), set('coverB', 'opacity', 0, { duration: 1100, ease: 'in' }), set('player', 'opacity', 0, { duration: 900 }), set('glowB', 'opacity', 0.45, { duration: 1500, ease: 'inOut' }), set('washB', 'opacity', 0.55, { duration: 1500 }))),
  at(11200, sign(1100)),
  ...music,
)

export default production({ size: [W, H], fps: 30, background: BG, fonts: INTER, stage, script: picture, tail: 1400 })
