// Little Moments 04 — "Better together" (a multiplayer design-canvas moment). 12 s.
// A lonely rectangle on a canvas. Three cursors arrive, each with its own colour, name and way of moving: one
// shapes, one writes, one brings colour. On a 100 BPM grid their moves become a dance, and a small app card is made.
// The canvas, the cursors and the people are invented; the picture is a stock photograph (Pexels).
import { at, camera, cursor, grid, group, image, parallel, production, rect, row, selection, sequence, set, sound, text, type, withSound } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Ease } from '../../src/model'
import { W, H, note, sign, signature } from './common'

const C = { canvas: '#f2f1ee', dot: '#dcd9d3', frame: '#ffffff', grey: '#d4d2ce', ink: '#1d1c1a', muted: '#8a877f',
  mika: '#12a594', jo: '#e8930c', ren: '#d43f8d', sky: '#bfe3dc', sun: '#ffd27a', hill: '#2f8f7f', hill2: '#5fb8a6' }
const b = grid(100) // one tempo for the hands and the music
const ROUND_IN = 646, DRAW_IN = 595 // how long Mika takes to reach the radius handle and the button's corner, so each press lands on a beat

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
  states: { shaped: { '': { x: 760, y: 300, width: 400, height: 440 }, grip: { x: 399, y: 439 } } } },
  // the picture Ren drops in: a stock photograph (Pexels), and two labels laid over it
  image({ id: 'band', x: 0, y: 0, width: 400, height: 190, src: 'examples/little-moments/photos/m-lake2.jpg', opacity: 0 }),
  pill('sun', 'Trail 04', 16, 16), pill('hills', '12 km', 288, 142),
  rect({ id: 'grip', x: 199, y: 139, width: 1, height: 1, opacity: 0 })) // the corner Mika holds: it goes where the corner goes
const CX = 760, CY = 300 // the card's final top-left (400 × 440)
const heading = text({ id: 'heading', x: CX + 32, y: CY + 216, text: 'Field notes', font: { size: 36, weight: 700, letterSpacing: -0.7 }, fill: C.ink })
const sub = text({ id: 'sub', x: CX + 32, y: CY + 266, text: 'A tiny journal for long walks', font: { size: 19, weight: 500 }, fill: C.muted })
const button = row({ id: 'button', kind: 'rect', x: CX + 32, y: CY + 336, width: 150, height: 54, radius: 27, justify: 'center', align: 'center', fill: C.grey },
  text({ id: 'blabel', text: 'Start', font: { size: 19, weight: 600 }, fill: '#ffffff' }))
// a little swatch strip that Ren pulls up
const swatches = row({ id: 'swatches', kind: 'rect', x: 1200, y: 250, pad: [10, 12, 10, 12], gap: 10, radius: 14, fill: '#ffffff', opacity: 0,
  shadow: { y: 10, blur: 28, color: '#000000', opacity: 0.14 } },
  ...[C.sky, C.mika, C.jo, C.ren].map((f, i) => rect({ id: `sw${i}`, width: 30, height: 30, radius: 15, fill: f })))

// ---- three cursors, each with its own way of moving: Mika glides, Jo darts, Ren overshoots a little and settles ----
type Who = 'mika' | 'jo' | 'ren'
const cursors = {
  mika: { color: C.mika, label: 'Mika', start: [380, 600], ease: { x: [0.45, 0, 0.25, 1], y: [0.3, 0, 0.4, 1] } },
  jo: { color: C.jo, label: 'Jo', start: [1500, 900], ease: { x: [0.2, 0, 0, 1], y: [0.1, 0, 0.1, 1] } },
  ren: { color: C.ren, label: 'Ren', start: [1560, 180], ease: { x: [0.3, 1.35, 0.5, 1], y: [0.35, 0, 0.3, 1.25] } },
} satisfies Record<Who, { color: string; label: string; start: [number, number]; ease: { x: Ease; y: Ease } }>
/** To a free spot on the canvas (cursor.move aims at a thing's middle). */
const go = (who: Who, x: number, y: number, ms: number): Cue => parallel(
  set(`cursor.${who}`, 'x', x, { duration: ms, ease: cursors[who].ease.x }), set(`cursor.${who}`, 'y', y, { duration: ms, ease: cursors[who].ease.y }))
const press = (who: Who, s: Parameters<typeof sound>[0]) => sequence(withSound(set(`cursor.${who}`, 'press', 1, { duration: 70, ease: 'out' }), s), set(`cursor.${who}`, 'press', 0, { duration: 180, ease: 'out' }))

// selections, one per person, following what each is working on
const selMika = selection('selMika', 'card', { color: C.mika, opacity: 0, radius: true })
const selJo = selection('selJo', 'heading', { color: C.jo, opacity: 0, handles: false, size: false })
const selJo2 = selection('selJo2', 'sub', { color: C.jo, opacity: 0, handles: false, size: false })
const selRen = selection('selRen', 'button', { color: C.ren, opacity: 0, handles: true, size: false })

const stage = group({ id: 'stage' },
  group({ id: 'world' }, dots, frame, card, heading, sub, button, selMika, selJo, selJo2, selRen, swatches),
  signature(C.ink))

// ---- the score: a light groove, and each person's own voice ----------------------------------------------------
const groove: Cue[] = [
  b.every(4, 16, 1, (k) => sound(note('kick', 0, k % 2 ? 0.3 : 0.5))),
  b.every(6.5, 16, 1, () => sound(note('hat', 0, 0.55, { pan: 0.25 }))),
  b.every(4, 16, 4, (k) => sound([note('pad', [0, 5, 3, 7][(k / 4) % 4] - 5, 0.55, { ms: 2600 }), note('pad', [4, 9, 7, 11][(k / 4) % 4] - 5, 0.45, { ms: 2600 }), note('sub', [0, 5, 3, 7][(k / 4) % 4], 0.5, { ms: 1800 })])),
]
const MIKA = (n: number) => note('pluck', n, 0.55, { pan: -0.3 })
const REN = (n: number) => note('pop', n, 0.45, { pan: 0.3 })

// ---- the picture --------------------------------------------------------------------------------------------
// a label is dropped a little way off and carried to its place
const SUN = { x: 74, y: 62 }, HILLS = { x: -92, y: -58 }
const picture = parallel(
  set('heading', 'chars', 0), set('sub', 'chars', 0), set('blabel', 'opacity', 0),
  cursor.hide({ duration: 0 }), camera.fit('fbox', { pad: 40, duration: 0 }),
  set('world', 'opacity', 0), at(0, set('world', 'opacity', 1, { duration: 700, ease: 'out' })),
  // 0:00–0:02 a lonely rectangle; one cursor appears and drifts in, to its corner
  at(900, cursor.show({ who: 'mika' }), cursor.move('grip', { who: 'mika', duration: 1100 })),
  // 0:02–0:05 Mika takes the corner and pulls the rectangle into shape; Jo and Ren arrive
  at(b(3.5) - 70, press('mika', MIKA(0))), b.at(3.5, set('selMika', 'opacity', 1, { duration: 120 })),
  b.at(4, cursor.hold('grip', b.len(1.5), { who: 'mika' }), // a state, not set(width…): a relayout carries the card's children with it
    { action: 'state', target: 'card', state: 'shaped', duration: b.len(1.5) }, set('card', 'fill', '#ffffff', { duration: b.len(1.5) }), sound(MIKA(7))),
  b.at(5.5, sound(MIKA(12)), set('card', 'stroke', '#e2dfd9', { duration: 400 })),
  b.at(3.6, cursor.show({ who: 'jo' }), go('jo', CX + 40, CY + 240, b.len(2))),
  b.at(4.6, cursor.show({ who: 'ren' }), go('ren', 1210, 300, b.len(1.6))),
  // Mika rounds the corners by the handle
  at(b(7) - ROUND_IN, cursor.round('card', 28, { who: 'mika', duration: b.len(1) })), b.at(7, sound(MIKA(5))),
  // Jo writes the heading
  at(b(6) - 70, press('jo', note('tap', 4, 0.6))), b.at(6, set('selJo', 'opacity', 1, { duration: 100 })),
  b.at(6.25, withSound(type('heading', 'Field notes', { interval: 70 }), note('tick', 2, 0.7, { pan: 0.1 }))),
  // Ren pulls up colour and fills the picture band
  at(b(7) - 70, press('ren', REN(0))), b.at(7, set('swatches', 'opacity', 1, { duration: 200 }), set('swatches', 'ty', 8), set('swatches', 'ty', 0, { duration: 300, ease: 'settle' })),
  b.at(7.5, cursor.move('sw0', { who: 'ren', duration: b.len(0.4) })),
  at(b(8) - 70, press('ren', REN(7))),
  b.at(8, set('band', 'opacity', 1, { duration: b.len(0.6), ease: 'out' }), set('band', 'scale', 1.08), set('band', 'scale', 1, { duration: b.len(1.5), ease: 'out' }), set('swatches', 'opacity', 0, { duration: 300 })),
  // 0:05–0:09 the dance: on the beat, everyone at once. Mika draws the button out
  b.at(8.5, set('selMika', 'opacity', 0, { duration: 200 }), set('selJo', 'opacity', 0, { duration: 200 })),
  at(b(9.5) - DRAW_IN, cursor.draw('button', { who: 'mika', duration: b.len(0.75) })), b.at(9.5, sound(MIKA(7))),
  b.at(9.5, go('ren', 1200, 520, b.len(1))),
  b.at(10.5, go('ren', CX + 32 + 120, CY + 350, b.len(0.4))),
  at(b(11) - 70, press('ren', REN(12))), b.at(11, set('selRen', 'opacity', 1, { duration: 100 }), set('button', 'fill', C.ren, { duration: b.len(0.5), ease: 'out' })),
  b.at(9, go('jo', CX + 34, CY + 290, b.len(0.6))),
  at(b(9.75) - 70, press('jo', note('tap', 7, 0.5))), b.at(9.75, set('selJo2', 'opacity', 1, { duration: 100 })),
  b.at(10, withSound(type('sub', 'A tiny journal for long walks', { interval: 38 }), note('tick', 5, 0.5, { pan: 0.1 }))),
  b.at(11.5, go('jo', CX + 90, CY + 372, b.len(0.35)), set('selJo2', 'opacity', 0, { duration: 200 })),
  at(b(12) - 70, press('jo', note('tap', 9, 0.5))), b.at(12, set('blabel', 'opacity', 1, { duration: 200 }), sound(note('tick', 9, 0.7))),
  // the picture gets its labels: Ren and Mika each drop one and carry it home, together
  ...([['ren', 'sun', SUN, 70, 40, REN(16)], ['mika', 'hills', HILLS, 330, 166, MIKA(12)]] as const).flatMap(([who, id, off, x, y, s]) => [
    set(id, 'tx', off.x), set(id, 'ty', off.y),
    b.at(11.9, go(who, CX + x + off.x, CY + y + off.y, b.len(0.7))), at(b(12.75) - 70, press(who, s)),
    b.at(12.75, set(id, 'opacity', 1, { duration: 150 }), set(id, 'scale', 0.6), set(id, 'scale', 1, { duration: b.len(0.5), ease: [0.3, 1.5, 0.5, 1] })),
    b.at(13.25, cursor.hold(id, b.len(0.75), { who }), set(id, 'tx', 0, { duration: b.len(0.75), ease: cursors.mika.ease.x }), set(id, 'ty', 0, { duration: b.len(0.75), ease: cursors.mika.ease.y })),
  ]),
  b.at(12.75, set('selRen', 'opacity', 0, { duration: 200 })), b.at(14, sound(MIKA(19))),
  // 0:09–0:12 they gather round what they made, then leave one by one
  b.at(14.5, go('mika', CX - 40, CY + 210, b.len(1.2)), go('jo', CX + 150, CY + 470, b.len(1.2)), go('ren', CX + 430, CY + 150, b.len(1.2))),
  b.at(16, sound([note('keys', 0, 0.35, { wet: 0.5 }), note('keys', 4, 0.3, { wet: 0.5 }), note('keys', 7, 0.3, { wet: 0.5 }), note('keys', 12, 0.25, { wet: 0.5 })])),
  b.at(16.5, cursor.hide({ who: 'mika', duration: 300 })), b.at(16.8, cursor.hide({ who: 'jo', duration: 300 })), b.at(17.1, cursor.hide({ who: 'ren', duration: 300 })),
  b.at(18, set('world', 'opacity', 0, { duration: 700 })),
  b.at(18.6, sign(1000)),
  ...groove,
)

export default production({ size: [W, H], fps: 30, background: C.canvas, fonts: INTER, cursors, stage, script: picture, tail: 1300 })
