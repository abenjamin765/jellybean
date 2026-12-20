// Little Moments 07 — "Everything finds its place" (a block-editor moment). 12 s.
// Fragments of a page float apart: text, a picture, checkboxes, half a thought. A cursor catches one and sets it in
// place; the rest respond and assemble into a page. One block moves; the others make room. Then silence.
// The page and its contents are invented.
import { at, column, cursor, group, morph, parallel, path, production, rect, row, set, sound, text } from '../../src/author'
import { INTER } from '../../src/props'
import type { Node } from '../../src/model'
import { W, H, note, sign, signature } from './common'

const C = { page: '#fbfaf7', ink: '#2f2d29', muted: '#8f8a80', line: '#e9e6df', box: '#cfcac0', check: '#2f6fe4', callout: '#f3efe6', tile1: '#2f6db5', tile2: '#e9eef6', tile3: '#f2c46b' }
const PX = 560, PW = 800
const t = (id: string, s: string, size: number, weight = 400, fill = C.ink, o: Partial<Node> = {}) => text({ id, text: s, font: { size, weight, letterSpacing: size > 40 ? -1 : 0 }, fill, ...o })

// ---- blocks ----------------------------------------------------------------------------------------------------
const HANDLE = 'M3 2a1.6 1.6 0 1 1 0 .01ZM9 2a1.6 1.6 0 1 1 0 .01ZM3 8a1.6 1.6 0 1 1 0 .01ZM9 8a1.6 1.6 0 1 1 0 .01ZM3 14a1.6 1.6 0 1 1 0 .01ZM9 14a1.6 1.6 0 1 1 0 .01Z'
const blk = (key: string, ...kids: Node[]) => row({ id: key, key, width: 'fill', gap: 14, align: 'center', pad: [6, 0, 6, 0] },
  path({ id: 'grip', width: 12, height: 16, d: HANDLE, stroke: C.muted, strokeWidth: 3.2, opacity: 0 }), ...kids)
const todo = (key: string, label: string, done = false) => blk(key,
  rect({ id: 'box', width: 24, height: 24, radius: 5, stroke: done ? C.check : C.box, strokeWidth: 2, fill: done ? C.check : C.page,
    states: { on: { '': { fill: C.check, stroke: C.check }, tick: { opacity: 1 } } } },
    path({ id: 'tick', x: 4, y: 5, width: 16, height: 14, d: 'M2 7.5L6 11.5L14 3', stroke: '#ffffff', strokeWidth: 2.6, opacity: done ? 1 : 0 })),
  t('label', label, 24, 400, C.ink))
const picture = blk('pic', rect({ id: 'img', width: PW - 26, height: 200, radius: 10, clip: true, fill: C.tile2 },
  ...Array.from({ length: 16 * 4 }, (_, i) => { const x = (i % 16) * 50, y = Math.floor(i / 16) * 50, k = (i * 7 + Math.floor(i / 16)) % 4
    return rect({ x: x + 4, y: y + 4, width: 42, height: 42, radius: k === 0 ? 21 : 3, fill: [C.tile1, C.tile2, C.tile3, '#ffffff'][k], stroke: C.tile1, strokeWidth: k === 1 ? 2 : 0 }) })))
const blocks = (o: 'a' | 'b') => [
  blk('h1', t('text', 'Weekend in Lisbon', 56, 700)),
  blk('p', t('text', 'Three slow days of trams, tiles and long lunches.', 24, 400, C.muted)),
  blk('callout', row({ id: 'box', kind: 'rect', width: PW - 26, pad: [16, 18, 16, 18], gap: 14, align: 'center', radius: 10, fill: C.callout },
    rect({ id: 'icon', width: 22, height: 22, radius: 6, fill: C.tile3 }), t('text', 'Flights land Friday at 9:40', 22, 500))),
  blk('h2', t('text', 'To do', 32, 700)),
  ...(o === 'a' ? [todo('tram', 'Book the tram tour'), todo('camera', 'Pack the film camera'), todo('fado', 'Find a fado bar')]
    : [todo('fado', 'Find a fado bar', true), todo('tram', 'Book the tram tour'), todo('camera', 'Pack the film camera')]),
  picture,
  blk('quote', rect({ id: 'bar', width: 4, height: 34, fill: C.ink }), t('text', 'Go where the light is.', 26, 400, C.ink, { font: { size: 26, weight: 400, style: 'normal' } })),
]
const page = column({ id: 'page', x: PX, y: 120, width: PW, gap: 8 }, ...blocks('a'))
const pageB = column({ id: 'pageB', x: PX, y: 120, width: PW, gap: 8, hidden: true }, ...blocks('b'))
const stage = group({ id: 'stage' }, group({ id: 'world' }, page, pageB), signature(C.ink))

// ---- chaos: where each fragment floats before it finds its place (offset from its slot, scale, blur) -----------
const KEYS = ['h1', 'p', 'callout', 'h2', 'tram', 'camera', 'fado', 'pic', 'quote'] as const
const CHAOS: Record<string, [number, number, number, number]> = { // dx, dy, scale, blur
  h1: [-380, 380, 0.8, 0], p: [430, 560, 0.9, 1.5], callout: [-470, 150, 0.85, 0], h2: [560, 60, 1.1, 2.5],
  tram: [-500, -190, 0.95, 0], camera: [520, 230, 0.8, 3], fado: [-420, 380, 1.05, 0], pic: [560, -460, 0.5, 2], quote: [-60, 200, 0.9, 1],
}
// each fragment drifts slowly while it waits
const drift = (k: string, i: number, until: number) => at(0, set(`page.${k}`, 'tx', CHAOS[k][0] + (i % 2 ? 26 : -22), { duration: until, ease: 'linear' }), set(`page.${k}`, 'ty', CHAOS[k][1] + (i % 3 ? -18 : 20), { duration: until, ease: 'linear' }))
// (interrupt: the settle takes over the drift wherever it has got to, so the drift needn't know when it ends)
const settle = (k: string, ms: number) => parallel(set(`page.${k}`, 'tx', 0, { duration: ms, ease: [0.3, 0, 0.1, 1], interrupt: true }), set(`page.${k}`, 'ty', 0, { duration: ms, ease: [0.3, 0, 0.1, 1], interrupt: true }),
  set(`page.${k}`, 'scale', 1, { duration: ms, ease: [0.3, 0, 0.1, 1] }), set(`page.${k}`, 'blur', 0, { duration: ms * 0.7 }), set(`page.${k}`, 'opacity', 1, { duration: ms * 0.5 }))

const ORDER = ['callout', 'p', 'h2', 'tram', 'camera', 'pic', 'quote', 'fado'] // the rest, in the order they arrive after the heading
const picture_ = parallel(
  cursor.hide({ duration: 0 }),
  set('camera', 'cx', 960), set('camera', 'cy', 540), set('camera', 'zoom', 1),
  // as the page assembles, it comes closer
  at(4300, set('camera', 'cy', 490, { duration: 2600, ease: [0.4, 0, 0.2, 1] }), set('camera', 'zoom', 1.28, { duration: 2600, ease: [0.4, 0, 0.2, 1] })),
  set('world', 'opacity', 0), at(0, set('world', 'opacity', 1, { duration: 900, ease: 'out' })),
  ...KEYS.flatMap((k) => [set(`page.${k}`, 'tx', CHAOS[k][0]), set(`page.${k}`, 'ty', CHAOS[k][1]), set(`page.${k}`, 'scale', CHAOS[k][2]), set(`page.${k}`, 'blur', CHAOS[k][3]), set(`page.${k}`, 'opacity', 0.82)]),
  // 0:00–0:02 floating
  ...ORDER.map((k, i) => drift(k, i, 7000)),
  at(0, set('page.h1', 'tx', CHAOS.h1[0] + 20, { duration: 2400, ease: 'linear' }), set('page.h1', 'ty', CHAOS.h1[1] - 14, { duration: 2400, ease: 'linear' })),
  // 0:02–0:05 the cursor catches the heading and carries it to the top
  at(900, cursor.show({ duration: 250 }), cursor.move('page.h1.text', { duration: 1100 })),
  at(2000, set('page.h1.grip', 'opacity', 1, { duration: 150 }), sound(note('tick', -4, 0.5))),
  at(2300, set('cursor', 'press', 1, { duration: 90 }), sound(note('tap', -2, 0.6))),
  at(2400, set('page.h1', 'tx', 0, { duration: 1200, ease: [0.4, 0, 0.2, 1] }), set('page.h1', 'ty', 0, { duration: 1200, ease: [0.4, 0, 0.2, 1] }),
    set('page.h1', 'scale', 1, { duration: 1200, ease: [0.4, 0, 0.2, 1] }), set('page.h1', 'opacity', 1, { duration: 400 }),
    set('cursor', 'x', PX + 160 - 0, { duration: 1200, ease: [0.4, 0, 0.2, 1] }), set('cursor', 'y', 160, { duration: 1200, ease: [0.4, 0, 0.2, 1] })),
  at(3600, set('cursor', 'press', 0, { duration: 120 }), set('page.h1.grip', 'opacity', 0, { duration: 300 }), sound([note('thock', 0, 0.6), note('keys', 12, 0.35, { wet: 0.5 })])),
  // 0:05–0:09 the rest respond, and assemble
  ...ORDER.map((k, i) => at(4300 + i * 190, settle(k, 1200), sound(note('keys', [14, 16, 19, 21, 23, 24, 26, 28][i], 0.22, { wet: 0.5, pan: i % 2 ? 0.3 : -0.3 })))),
  at(4000, sound([note('pad', 0, 0.45, { ms: 4800 }), note('pad', 7, 0.35, { ms: 4800 }), note('pad', 12, 0.25, { ms: 4800 })])),
  at(4000, cursor.move('page.fado.label', { duration: 2700 })),
  // one block moves (the last to-do goes to the top of the list, ticked); its neighbours make room
  at(6900, set('page.fado.grip', 'opacity', 1, { duration: 150 })),
  at(7100, set('cursor', 'press', 1, { duration: 90 }), sound(note('tap', 0, 0.6))),
  at(7200, morph('page', 'pageB', { duration: 900, ease: [0.3, 0, 0.1, 1] }), sound(note('swell', 0, 0.25, { ms: 700 }))),
  at(7200, cursor.move('pageB.fado.label', { duration: 900 })),
  at(8150, set('cursor', 'press', 0, { duration: 120 }), sound([note('thock', 2, 0.5), note('keys', 19, 0.3, { wet: 0.5 }), note('keys', 24, 0.22, { wet: 0.5, delay: 90 })])),
  at(8400, cursor.hide({ duration: 600 })),
  // 0:09–0:12 the page rests, in silence
  at(10600, set('world', 'opacity', 0, { duration: 700 })),
  at(11000, sign(1000)),
)

export default production({ size: [W, H], fps: 30, background: C.page, fonts: INTER, stage, script: picture_, tail: 1300 })
