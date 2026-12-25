// Little Moments 04 — "Better together" (a multiplayer design-canvas moment). 12 s.
// A lonely rectangle on a canvas. Three cursors arrive, each with its own colour, name and way of moving: one
// shapes, one writes, one brings colour. On a 100 BPM grid their moves become a dance, and a small app card is made.
// The canvas, the cursors and the people are invented; the picture is a stock photograph (Pexels).
import { at, camera, cursor, group, image, parallel, path, production, rect, row, selection, sequence, set, sound, text, type, withSound } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Ease, Node } from '../../src/model'
import { W, H, note, sign, signature } from './common'

const C = { canvas: '#f2f1ee', dot: '#dcd9d3', frame: '#ffffff', grey: '#d4d2ce', ink: '#1d1c1a', muted: '#8a877f',
  mika: '#12a594', jo: '#e8930c', ren: '#d43f8d', sky: '#bfe3dc', sun: '#ffd27a', hill: '#2f8f7f', hill2: '#5fb8a6' }
const BEAT = 600 // 100 BPM
const b = (n: number) => Math.round(n * BEAT)

// ---- the canvas: a dot grid, a frame, and the lonely rectangle ------------------------------------------------
const dots = group({ id: 'dots' }, ...Array.from({ length: 24 * 14 }, (_, i) => rect({ x: 40 + (i % 24) * 80, y: 40 + Math.floor(i / 24) * 80, width: 3, height: 3, radius: 1.5, fill: C.dot })))
const FX = 560, FY = 190, FW = 800, FH = 640
const frame = group({ id: 'frame' },
  text({ id: 'flabel', x: FX, y: FY - 30, text: 'Frame 1', font: { size: 16, weight: 500 }, fill: C.muted }),
  rect({ id: 'fbox', x: FX, y: FY, width: FW, height: FH, fill: C.frame, shadow: { y: 2, blur: 8, color: '#000000', opacity: 0.06 } }))
const pill = (id: string, label: string, x: number, y: number) => row({ id, kind: 'rect', x, y, pad: [6, 12, 7, 12], radius: 99, fill: '#ffffffe6', opacity: 0 },
  text({ text: label, font: { size: 15, weight: 600 }, fill: C.ink }))
// the card: starts as a plain grey rectangle in the frame's middle
const card = rect({ id: 'card', x: 860, y: 440, width: 200, height: 140, fill: C.grey, clip: true,
  states: { shaped: { '': { x: 760, y: 300, width: 400, height: 440 } } } },
  // the picture Ren drops in: a stock photograph (Pexels), and two labels laid over it
  image({ id: 'band', x: 0, y: 0, width: 400, height: 190, src: 'examples/little-moments/photos/m-lake2.jpg', opacity: 0 }),
  pill('sun', 'Trail 04', 16, 16), pill('hills', '12 km', 288, 142), rect({ id: 'hills2', width: 1, height: 1, opacity: 0 }))
const CX = 760, CY = 300 // the card's final top-left (400 × 440)
const heading = text({ id: 'heading', x: CX + 32, y: CY + 216, text: 'Field notes', font: { size: 36, weight: 700, letterSpacing: -0.7 }, fill: C.ink })
const sub = text({ id: 'sub', x: CX + 32, y: CY + 266, text: 'A tiny journal for long walks', font: { size: 19, weight: 500 }, fill: C.muted })
const button = row({ id: 'button', kind: 'rect', x: CX + 32, y: CY + 336, width: 150, height: 54, radius: 27, justify: 'center', align: 'center', fill: C.grey },
  text({ id: 'blabel', text: 'Start', font: { size: 19, weight: 600 }, fill: '#ffffff' }))
// a little swatch strip that Ren pulls up
const swatches = row({ id: 'swatches', kind: 'rect', x: 1200, y: 250, pad: [10, 12, 10, 12], gap: 10, radius: 14, fill: '#ffffff', opacity: 0,
  shadow: { y: 10, blur: 28, color: '#000000', opacity: 0.14 } },
  ...[C.sky, C.mika, C.jo, C.ren].map((f, i) => rect({ id: `sw${i}`, width: 30, height: 30, radius: 15, fill: f })))

// ---- three cursors: an arrow in their colour and a name tag ---------------------------------------------------
const ARROW = 'M0 0L0 25L7 19L12 30L17 28L12 17L21 17Z'
const who = (id: string, name: string, fill: string, x: number, y: number): Node => group({ id, x, y, width: 1, height: 1, opacity: 0 },
  path({ id: 'arrow', x: 0, y: 0, width: 22, height: 31, d: ARROW, fill, stroke: '#ffffff', strokeWidth: 1.6 }),
  row({ id: 'tag', kind: 'rect', x: 16, y: 30, pad: [5, 10, 6, 10], radius: 8, fill }, text({ id: 'n', text: name, font: { size: 15, weight: 600 }, fill: '#ffffff' })))
const START = { mika: [380, 600], jo: [1500, 900], ren: [1560, 180] } as const
const cursors = group({ id: 'cursors' }, who('mika', 'Mika', C.mika, ...START.mika), who('jo', 'Jo', C.jo, ...START.jo), who('ren', 'Ren', C.ren, ...START.ren))
const pos = { mika: [...START.mika], jo: [...START.jo], ren: [...START.ren] } as Record<'mika' | 'jo' | 'ren', number[]>
// each has its own way of moving: Mika glides, Jo darts, Ren overshoots a little and settles
const STYLE: Record<'mika' | 'jo' | 'ren', { ex: Ease; ey: Ease }> = {
  mika: { ex: [0.45, 0, 0.25, 1], ey: [0.3, 0, 0.4, 1] },
  jo: { ex: [0.2, 0, 0, 1], ey: [0.1, 0, 0.1, 1] },
  ren: { ex: [0.3, 1.35, 0.5, 1], ey: [0.35, 0, 0.3, 1.25] },
}
const go = (k: 'mika' | 'jo' | 'ren', x: number, y: number, ms: number, ease?: Ease): Cue => {
  const [x0, y0] = START[k]; pos[k] = [x, y]
  return parallel(set(k, 'tx', x - x0, { duration: ms, ease: ease ?? STYLE[k].ex }), set(k, 'ty', y - y0, { duration: ms, ease: ease ?? STYLE[k].ey }))
}
const press = (k: string, s: Parameters<typeof sound>[0]) => sequence(withSound(set(`${k}.arrow`, 'scale', 0.86, { duration: 70, ease: 'out' }), s), set(`${k}.arrow`, 'scale', 1, { duration: 180, ease: 'settle' }))

// selections, one per person, following what each is working on
const selMika = selection('selMika', 'card', { color: C.mika, opacity: 0, radius: true })
const selJo = selection('selJo', 'heading', { color: C.jo, opacity: 0, handles: false, size: false })
const selJo2 = selection('selJo2', 'sub', { color: C.jo, opacity: 0, handles: false, size: false })
const selRen = selection('selRen', 'button', { color: C.ren, opacity: 0, handles: true, size: false })

const stage = group({ id: 'stage' },
  group({ id: 'world' }, dots, frame, card, heading, sub, button, selMika, selJo, selJo2, selRen, swatches, cursors),
  signature(C.ink))

// ---- the score: a light groove, and each person's own voice ----------------------------------------------------
const groove: Cue[] = []
for (let k = 4; k < 16; k++) {
  groove.push(at(b(k), sound(note('kick', 0, k % 2 ? 0.3 : 0.5))))
  if (k >= 6) groove.push(at(b(k + 0.5), sound(note('hat', 0, 0.55, { pan: 0.25 }))))
  if (k % 4 === 0) groove.push(at(b(k), sound([note('pad', [0, 5, 3, 7][(k / 4) % 4] - 5, 0.55, { ms: 2600 }), note('pad', [4, 9, 7, 11][(k / 4) % 4] - 5, 0.45, { ms: 2600 }), note('sub', [0, 5, 3, 7][(k / 4) % 4], 0.5, { ms: 1800 })])))
}
const MIKA = (n: number) => note('pluck', n, 0.55, { pan: -0.3 })
const REN = (n: number) => note('pop', n, 0.45, { pan: 0.3 })

// ---- the picture --------------------------------------------------------------------------------------------
const picture = parallel(
  set('heading', 'chars', 0), set('sub', 'chars', 0), set('blabel', 'opacity', 0), set('button', 'opacity', 0), set('button', 'bw', 0), set('button', 'bh', 0),
  cursor.hide({ duration: 0 }), camera.fit('fbox', { pad: 40, duration: 0 }),
  set('world', 'opacity', 0), at(0, set('world', 'opacity', 1, { duration: 700, ease: 'out' })),
  // 0:00–0:02 a lonely rectangle; one cursor appears and drifts in
  at(900, set('mika', 'opacity', 1, { duration: 250 }), go('mika', 1060, 580, 1100)),
  // 0:02–0:05 Mika takes the rectangle and shapes it; Jo and Ren arrive
  at(b(3.5) - 70, press('mika', MIKA(0))), at(b(3.5), set('selMika', 'opacity', 1, { duration: 120 })),
  at(b(4) + 60, go('mika', 1060 + 100, 580 + 160, b(1.5) - 60, 'layout')), // the corner stays under the cursor: same start, length and ease as the relayout
  // (a state, not set(bx…): a relayout carries the card's children with it)
  at(b(4) + 60, { action: 'state', target: 'card', state: 'shaped', duration: b(1.5) - 60 }, set('card', 'fill', '#ffffff', { duration: b(1.5) })),
  at(b(4), sound(MIKA(7))), at(b(5.5), sound(MIKA(12)), set('card', 'stroke', '#e2dfd9', { duration: 400 })),
  at(b(3.6), set('jo', 'opacity', 1, { duration: 250 }), go('jo', CX + 40, CY + 240, b(2))),
  at(b(4.6), set('ren', 'opacity', 1, { duration: 250 }), go('ren', 1210, 300, b(1.6))),
  // Mika rounds the corners
  at(b(6), go('mika', CX + 24, CY + 24, b(0.8))),
  at(b(6.8), press('mika', MIKA(5)), set('card', 'radius', 28, { duration: b(1), ease: STYLE.mika.ex }), go('mika', CX + 28 + 14, CY + 28 + 14, b(1))),
  // Jo writes the heading
  at(b(6) - 70, press('jo', note('tap', 4, 0.6))), at(b(6), set('selJo', 'opacity', 1, { duration: 100 })),
  at(b(6.25), withSound(type('heading', 'Field notes', { interval: 70 }), note('tick', 2, 0.7, { pan: 0.1 }))),
  // Ren pulls up colour and fills the picture band
  at(b(7) - 70, press('ren', REN(0))), at(b(7), set('swatches', 'opacity', 1, { duration: 200 }), set('swatches', 'ty', 8), set('swatches', 'ty', 0, { duration: 300, ease: 'settle' })),
  at(b(7.5), go('ren', 1222 + 40 * 0, 275, b(0.5))),
  at(b(8) - 70, press('ren', REN(7))),
  at(b(8), set('band', 'opacity', 1, { duration: b(0.6), ease: 'out' }), set('band', 'scale', 1.08), set('band', 'scale', 1, { duration: b(1.5), ease: 'out' }), set('swatches', 'opacity', 0, { duration: 300 })),
  // 0:05–0:09 the dance: on the beat, everyone at once
  at(b(8.5), go('mika', CX + 32, CY + 336, b(1))), at(b(8.5), set('selMika', 'opacity', 0, { duration: 200 }), set('selJo', 'opacity', 0, { duration: 200 })),
  at(b(9.5) - 70, press('mika', MIKA(7))),
  at(b(9.5), set('button', 'opacity', 1, { duration: 0 }), set('button', 'bw', 150, { duration: b(0.75), ease: STYLE.mika.ex }), set('button', 'bh', 54, { duration: b(0.75), ease: STYLE.mika.ey }), go('mika', CX + 32 + 150, CY + 336 + 54, b(0.75))),
  at(b(9.5), go('ren', 1200, 520, b(1))),
  at(b(10.5), go('ren', CX + 32 + 120, CY + 350, b(0.5))),
  at(b(11) - 70, press('ren', REN(12))), at(b(11), set('selRen', 'opacity', 1, { duration: 100 }), set('button', 'fill', C.ren, { duration: b(0.5), ease: 'out' })),
  at(b(9), go('jo', CX + 34, CY + 290, b(0.75))),
  at(b(9.75) - 70, press('jo', note('tap', 7, 0.5))), at(b(9.75), set('selJo2', 'opacity', 1, { duration: 100 })),
  at(b(10), withSound(type('sub', 'A tiny journal for long walks', { interval: 38 }), note('tick', 5, 0.5, { pan: 0.1 }))),
  at(b(11.5), go('jo', CX + 90, CY + 372, b(0.5)), set('selJo2', 'opacity', 0, { duration: 200 })),
  at(b(12) - 70, press('jo', note('tap', 9, 0.5))), at(b(12), set('blabel', 'opacity', 1, { duration: 200 }), sound(note('tick', 9, 0.7))),
  // the picture band comes alive: Ren's sun, Mika's hills
  at(b(12), go('ren', CX + 70, CY + 30, b(0.75))), at(b(12.75) - 70, press('ren', REN(16))),
  at(b(12.75), set('sun', 'opacity', 1, { duration: 150 }), set('sun', 'scale', 0.6), set('sun', 'scale', 1, { duration: b(0.75), ease: [0.3, 1.5, 0.5, 1] }), set('selRen', 'opacity', 0, { duration: 200 })),
  at(b(12), go('mika', CX + 320, CY + 155, b(0.75))), at(b(12.75) - 70, press('mika', MIKA(12))),
  at(b(12.75), set('hills', 'opacity', 1, { duration: 150 }), set('hills', 'scale', 0.6), set('hills', 'scale', 1, { duration: b(0.75), ease: [0.3, 1.5, 0.5, 1] })),
  at(b(13.25), sound(MIKA(19))),
  // 0:09–0:12 they gather round what they made, then leave one by one
  at(b(14.5), go('mika', CX - 40, CY + 210, b(1.2)), go('jo', CX + 150, CY + 470, b(1.2)), go('ren', CX + 430, CY + 150, b(1.2))),
  at(b(16), sound([note('keys', 0, 0.35, { wet: 0.5 }), note('keys', 4, 0.3, { wet: 0.5 }), note('keys', 7, 0.3, { wet: 0.5 }), note('keys', 12, 0.25, { wet: 0.5 })])),
  at(b(16.5), set('mika', 'opacity', 0, { duration: 300 })), at(b(16.8), set('jo', 'opacity', 0, { duration: 300 })), at(b(17.1), set('ren', 'opacity', 0, { duration: 300 })),
  at(b(18), set('world', 'opacity', 0, { duration: 700 })),
  at(b(18.6), sign(1000)),
  ...groove,
)

export default production({ size: [W, H], fps: 30, background: C.canvas, fonts: INTER, stage, script: picture, tail: 1300 })
