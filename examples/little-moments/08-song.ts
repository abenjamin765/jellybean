// Little Moments 08 — "That song" (a song-recognition moment). 13 s.
// An unfamiliar song plays, far away and muffled. A single button appears and is pressed. Waves answer the music and
// fragments of sound become visible around it. The waves draw in, a moment of stillness, then the artwork and the
// track emerge, and the song comes into focus. Song, title, artist and artwork are invented; the music is synthesized.
import { cursor, group, parallel, production, rect, reveal, sequence, set, sound, state, text, column } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Node, Sound } from '../../src/model'
import { W, H, at, note, sign, signature } from './common'

const C = { bg: '#06070d', glow: '#3a4fff', warm: '#ff7a4d', ring: '#a9b8ff', btn: '#f5f6ff', ink: '#06070d', frag: '#c9d3ff', title: '#f5f6ff', muted: '#9aa0bd' }
const CX = 960, CY = 440, R = 110 // the button: a disc 220 across
const CV = { x: 740, y: 150, s: 440 } // the artwork it becomes

// ---- the music: 96 BPM in A minor ----------------------------------------------------------------------------
const BEAT = 625
const music: Cue[] = []
const hit = (ms: number, s: Sound | Sound[]) => music.push(at(ms, sound(s)))
const MEL = [9, 12, 16, 14, 12, 9, 7, 9, 4, 7, 9, 12]
const CHORD = [[-3, 0, 4], [-7, -3, 0], [-4, 0, 3], [-5, -1, 2]] // Am F G♯dim-ish → E: a little unresolved
// far away (through a wall, across a room): low-passed, wet, quiet
for (let k = 0; k < 10; k++) {
  const t = k * BEAT
  hit(t, note('keys', MEL[k % 12], 0.42, { lp: 1100, wet: 0.6 }))
  if (k % 2) hit(t + BEAT / 2, note('keys', MEL[(k + 3) % 12] - 5, 0.2, { lp: 1000, wet: 0.6 }))
  hit(t, note('kick', 0, 0.5, { lp: 260 }))
  if (k % 4 === 0) hit(t, note('sub', -3 + [0, -4, -1, -5][(k / 4) % 4], 0.5, { lp: 500, ms: 2400 }))
}
// stillness from 6.6 s; at 7.6 s the song comes into focus: full, close and bright
const IN = 7600
hit(IN - 520, note('swell', 0, 0.5, { ms: 520 }))
for (let j = 0; j < 8; j++) {
  const t = IN + j * BEAT, g = j < 5 ? 1 : 1 - (j - 4) / 4.2
  if (j % 4 === 0) { const ch = CHORD[(j / 4) % 4]; hit(t, [...ch.map((n, i) => note('pad', n, (0.7 - i * 0.1) * g, { ms: 2600 })), note('sub', ch[0], 0.8 * g, { ms: 2400 })]) }
  hit(t, note('keys', MEL[j % 12], 0.6 * g, { wet: 0.35 }))
  hit(t + BEAT / 2, note('pluck', MEL[(j + 3) % 12] + 7, 0.3 * g, { pan: j % 2 ? 0.35 : -0.35, wet: 0.4 }))
  hit(t, note('kick', 0, (j % 2 ? 0.35 : 0.6) * g))
  hit(t + BEAT / 2, note('hat', 0, 0.6 * g, { pan: 0.3 }))
}

// ---- the picture ----------------------------------------------------------------------------------------------
const disc = (id: string, d: number, o: Partial<Node> = {}) => rect({ id, x: CX - d / 2, y: CY - d / 2, width: d, height: d, radius: d / 2, ...o })
const GLYPH = [30, 54, 76, 54, 30]
const art = group({ id: 'art', opacity: 0 },
  rect({ x: 0, y: 0, width: CV.s, height: CV.s, fill: '#13214a' }),
  ...Array.from({ length: 7 }, (_, i) => rect({ x: 0, y: 250 + i * 28, width: CV.s, height: 10, fill: '#24407f' })),
  rect({ x: 150, y: 70, width: 210, height: 210, radius: 105, fill: '#f3c2a0' }),
  rect({ x: 96, y: 128, width: 120, height: 120, radius: 60, fill: '#f8eee0' }),
  rect({ x: 40, y: 380, width: 70, height: 6, radius: 3, fill: '#f8eee0' }))
const button = rect({ id: 'button', x: CX - R, y: CY - R, width: 2 * R, height: 2 * R, radius: R, fill: C.btn, clip: true,
  states: { cover: { '': { x: CV.x, y: CV.y, width: CV.s, height: CV.s, radius: 22 }, glyph: { opacity: 0 }, art: { opacity: 1 } } } },
  group({ id: 'glyph' }, ...GLYPH.map((h, i) => rect({ id: `bar${i}`, x: R - 45 + i * 18, y: R - h / 2, width: 10, height: h, radius: 5, fill: C.ink }))),
  art)

// fragments of sound: small bars and dots in a ring around the button (seeded, so every render is the same)
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const FR = Array.from({ length: 34 }, (_, i) => {
  const a = (i / 34) * Math.PI * 2 + rnd() * 0.3, r = 300 + rnd() * 420, dot = i % 3 === 0, h = dot ? 10 : 18 + rnd() * 52
  return { id: `f${i}`, dx: Math.cos(a) * r * 1.25, dy: Math.sin(a) * r * 0.8, h, w: dot ? 10 : 8, o: 0.35 + rnd() * 0.6, blur: r > 600 ? 3 : 0 }
})
const frags = FR.map((f) => rect({ id: f.id, x: CX - f.w / 2, y: CY - f.h / 2, width: f.w, height: f.h, radius: f.w / 2, fill: C.frag, opacity: 0, blur: f.blur }))
const RINGS = 5, CONV = 3
const rings = [...Array.from({ length: RINGS }, (_, i) => disc(`ring${i}`, 2 * R, { fill: 'none', stroke: C.ring, strokeWidth: 3, opacity: 0 })),
  ...Array.from({ length: CONV }, (_, i) => disc(`conv${i}`, 2 * R, { fill: 'none', stroke: C.ring, strokeWidth: 2, opacity: 0 }))]
const info = column({ id: 'info', x: 0, y: CV.y + CV.s + 44, width: W, align: 'center', gap: 10 },
  text({ id: 'title', text: 'Paper Moons', font: { size: 46, weight: 700, letterSpacing: -0.5 }, fill: C.title, opacity: 0 }),
  text({ id: 'artist', text: 'Oda Wren', font: { size: 28, weight: 400 }, fill: C.muted, opacity: 0 }))
const glow = disc('glow', 760, { fill: C.glow, opacity: 0, blur: 150 })
const stage = group({ id: 'stage' }, group({ id: 'world' }, glow, ...rings, ...frags, button, info), signature(C.title))

const LISTEN = 2400, CONVERGE = 5900, STILL = 6600
const pulse = (i: number, t0: number) => at(t0,
  sequence(parallel(set(`ring${i}`, 'scale', 1), set(`ring${i}`, 'opacity', 0.7), set(`ring${i}`, 'strokeWidth', 4)),
    parallel(set(`ring${i}`, 'scale', 4.2, { duration: 1400, ease: [0.1, 0.6, 0.3, 1] }), set(`ring${i}`, 'opacity', 0, { duration: 1400, ease: 'out' }), set(`ring${i}`, 'strokeWidth', 1, { duration: 1400 }))))
const beats = (from: number, to: number) => Array.from({ length: Math.floor((to - from) / BEAT) }, (_, k) => from + k * BEAT)

const picture = parallel(
  cursor.hide({ duration: 0 }), cursor.shape('touch'),
  set('button', 'opacity', 0), set('button', 'scale', 0.6),
  // 0:00–0:02 a song, somewhere; a single button
  at(700, set('glow', 'opacity', 0.28, { duration: 1400, ease: 'out' }), set('button', 'opacity', 1, { duration: 600, ease: 'out' }), set('button', 'scale', 1, { duration: 900, ease: [0.2, 1.3, 0.4, 1] })),
  at(1300, cursor.show({ duration: 200 }), cursor.move('button', { duration: 800 })),
  at(2200, cursor.click('button', { sound: note('tap', 0, 0.7) })),
  at(LISTEN, set('glow', 'opacity', 0.5, { duration: 600 }), set('glow', 'scale', 1.15, { duration: 3000, ease: 'out' })),
  at(LISTEN + 400, cursor.hide({ duration: 300 })),
  // 0:02–0:06 listening: waves on the beat, the glyph moves with the music, fragments of sound gather
  ...beats(LISTEN, CONVERGE - 1300).map((t, k) => pulse(k % RINGS, t)),
  ...GLYPH.flatMap((_, i) => beats(LISTEN, STILL).map((t, k) => at(t, sequence(set(`button.glyph.bar${i}`, 'scale', 1 + 0.25 * (((k + i * 2) % 3) / 2), { duration: 90 }), set(`button.glyph.bar${i}`, 'scale', 1, { duration: 400, ease: 'out' }))))),
  ...FR.flatMap((f, i) => [
    set(f.id, 'tx', f.dx), set(f.id, 'ty', f.dy),
    at(LISTEN + 300 + i * 40, set(f.id, 'opacity', f.o, { duration: 500 })),
    at(LISTEN + 300, set(f.id, 'tx', f.dx * 0.6, { duration: 6000, ease: 'linear' }), set(f.id, 'ty', f.dy * 0.6, { duration: 6000, ease: 'linear' })),
    ...beats(LISTEN + 1500, CONVERGE).filter((_, k) => (k + i) % 3 === 0).map((t) => at(t, sequence(set(f.id, 'scale', 1.5, { duration: 80 }), set(f.id, 'scale', 1, { duration: 450, ease: 'out' })))),
    // 0:06 the waves draw in: every fragment falls into the button, wherever its drift has got to
    at(CONVERGE + (i % 7) * 40, set(f.id, 'tx', 0, { duration: 650, ease: [0.5, 0, 0.9, 0.6], interrupt: true }), set(f.id, 'ty', 0, { duration: 650, ease: [0.5, 0, 0.9, 0.6], interrupt: true }),
      set(f.id, 'opacity', 0, { duration: 650, ease: 'in' })),
  ]),
  ...Array.from({ length: CONV }, (_, i) => at(CONVERGE + i * 180, sequence(parallel(set(`conv${i}`, 'scale', 4.5), set(`conv${i}`, 'opacity', 0)),
    parallel(set(`conv${i}`, 'scale', 1, { duration: 600, ease: [0.5, 0, 0.9, 0.7] }), set(`conv${i}`, 'opacity', 0.8, { duration: 600, ease: 'in' })), set(`conv${i}`, 'opacity', 0, { duration: 150 })))),
  at(CONVERGE + 900, sound(note('pop', 5, 0.35, { wet: 0.6 })), set('glow', 'opacity', 0.18, { duration: 700 }), set('glow', 'scale', 0.8, { duration: 700 })),
  // 0:07 stillness
  // 0:07.6 the artwork opens out of the button; the track; the song, close
  at(IN - 200, state('button', 'cover', { duration: 900 }), set('button', 'fill', '#13214a', { duration: 300 })),
  at(IN, set('glow', 'fill', C.warm), set('glow', 'scale', 1.4, { duration: 1600, ease: 'out' }), set('glow', 'opacity', 0.32, { duration: 1200, ease: 'out' })),
  at(IN + 500, reveal('info.title', { from: 'below', duration: 600 })),
  at(IN + 700, reveal('info.artist', { from: 'below', duration: 600 })),
  ...beats(IN + 4 * BEAT, IN + 7 * BEAT).map((t) => at(t, sequence(set('glow', 'scale', 1.47, { duration: 90 }), set('glow', 'scale', 1.4, { duration: 500, ease: 'out' })))),
  at(11000, set('world', 'opacity', 0, { duration: 800 })),
  at(11500, sign(1000)),
  ...music,
)

export default production({ size: [W, H], fps: 30, background: C.bg, fonts: INTER, stage, script: picture, tail: 1200 })
