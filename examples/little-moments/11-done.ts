// Little Moments 11 — "Done" (a task-board moment). 12.5 s.
// A card is picked up: it lifts and casts a soft shadow. The camera follows it across the board while the other cards
// make room. It lands in Done, a check appears, and the whole board exhales. The board and its cards are invented; two covers are stock photographs (Pexels).
import { camera, column, cursor, group, image, morph, parallel, path, production, rect, row, sequence, set, sound, text } from '../../src/author'
import { INTER } from '../../src/props'
import type { Node, Sound } from '../../src/model'
import { W, H, at, note, sign, signature } from './common'

const C = { list: '#f4f1ec', card: '#ffffff', ink: '#2a2f3a', muted: '#8b8f99', shadow: '#1d2433', green: '#2fa66a',
  amber: '#f2a65a', sky: '#5aa9e6', rose: '#e8737a', violet: '#9b7be0', sage: '#8fbf8a' }
const LW = 340, GAP = 28, BX = 140, BY = 220
const listX = (k: number) => BX + k * (LW + GAP)

type Card = { key: string; title: string; chips: string[]; who: string; date?: string; cover?: string[] }
const avatar = (who: string) => rect({ width: 28, height: 28, radius: 14, fill: who })
const card = (c: Card, done = false) => column({ id: c.key, key: c.key, kind: 'rect', width: LW - 28, pad: [14, 16, 14, 16], gap: 10, radius: 12, fill: C.card,
  shadow: { y: 1, blur: 3, color: C.shadow, opacity: 0.16 } },
  ...(c.cover ? [c.cover.length === 1 ? image({ id: 'cover', width: LW - 60, height: 96, radius: 8, src: `examples/little-moments/photos/${c.cover[0]}.jpg` })
    : rect({ id: 'cover', width: LW - 60, height: 96, radius: 8, fill: `linear(135deg, ${c.cover.join(', ')})` })] : []),
  row({ id: 'chips', gap: 6 }, ...c.chips.map((fill, i) => rect({ id: `chip${i}`, width: 44, height: 8, radius: 4, fill }))),
  text({ id: 'title', text: c.title, font: { size: 21, weight: 500 }, fill: C.ink }),
  row({ id: 'foot', gap: 10, align: 'center' }, avatar(c.who), ...(c.date ? [text({ id: 'date', text: c.date, font: { size: 15, weight: 500 }, fill: C.muted })] : []),
    rect({ id: 'badge', width: 28, height: 28, radius: 14, fill: C.green, opacity: done ? 0 : 0 },
      path({ x: 7, y: 8, width: 14, height: 12, d: 'M1 6L5 10L13 2', stroke: '#ffffff', strokeWidth: 3 }))))
const list = (key: string, title: string, cards: Node[]) => column({ id: key, key, kind: 'rect', width: LW, pad: [16, 14, 16, 14], gap: 12, radius: 16, fill: C.list },
  row({ id: 'head', gap: 10, align: 'center' }, text({ text: title, font: { size: 22, weight: 700 }, fill: C.ink }), text({ id: 'count', text: String(cards.length), font: { size: 18, weight: 500 }, fill: C.muted })),
  ...cards)

const VAN: Card = { key: 'van', title: 'Book the van', chips: [C.amber, C.sky], who: '#e8a07a', date: 'Fri 12' }
const DOING: Card[] = [{ key: 'darkroom', title: 'Pack the darkroom', chips: [C.violet], who: '#7aa6e8', date: 'Thu 11' }, { key: 'measure', title: 'Measure the new space', chips: [C.sky], who: '#e8a07a' }]
const DONE: Card[] = [{ key: 'space', title: 'Find a new space', chips: [C.sage], who: '#7aa6e8', cover: ['nook7'] }, { key: 'lease', title: 'Sign the lease', chips: [C.sage, C.rose], who: '#b48ae0' }, { key: 'neighbours', title: 'Tell the neighbours', chips: [C.rose], who: '#e8a07a' }]
const board = (moved: boolean) => row({ id: moved ? 'boardB' : 'board', x: BX, y: BY, gap: GAP, align: 'start', hidden: moved },
  list('ideas', 'Ideas', [card({ key: 'plants', title: 'A wall of plants?', chips: [C.sage], who: '#b48ae0' }), card({ key: 'neon', title: 'Neon sign for the door', chips: [C.rose], who: '#7aa6e8', cover: ['neon2'] }), card({ key: 'night', title: 'Open studio night', chips: [C.violet, C.amber], who: '#e8a07a', date: 'May 3' })]),
  list('todo', 'To do', [card({ key: 'shelves', title: 'Order shelving', chips: [C.amber], who: '#7aa6e8', date: 'Wed 10' }), card({ key: 'boxes', title: 'Label the boxes', chips: [C.sky], who: '#b48ae0' }), card({ key: 'lights', title: 'Hang the lights', chips: [C.violet], who: '#e8a07a' })]),
  list('doing', 'Doing', moved ? DOING.map((c) => card(c)) : [card(VAN), ...DOING.map((c) => card(c))]),
  list('review', 'Review', [card({ key: 'plan', title: 'Floor plan, v3', chips: [C.sky, C.amber], who: '#7aa6e8', cover: ['#dfe9f5', '#9fc0e8'] }), card({ key: 'swatches', title: 'Paint swatches', chips: [C.rose], who: '#b48ae0', date: 'Tue 9' })]),
  list('done', 'Done', moved ? [card(VAN, true), ...DONE.map((c) => card(c))] : DONE.map((c) => card(c))))

const header = group({ id: 'header' },
  text({ x: BX + 4, y: 120, text: 'Studio move', font: { size: 40, weight: 700, letterSpacing: -0.5 }, fill: '#ffffff' }),
  ...['#e8a07a', '#7aa6e8', '#b48ae0'].map((fill, i) => rect({ x: BX + 300 + i * 26, y: 124, width: 36, height: 36, radius: 18, fill, stroke: '#ffffff', strokeWidth: 3 })))
const backdrop = rect({ id: 'backdrop', x: -1200, y: -800, width: W + 2400, height: H + 1600, fill: 'linear(150deg, #5b6fb0, #8a7fc0 45%, #e3a08c)' })
const stage = group({ id: 'stage' }, group({ id: 'world' }, backdrop, header, board(false), board(true)), signature('#ffffff'))

// ---- sound -------------------------------------------------------------------------------------------------------
const music: ReturnType<typeof at>[] = []
const hit = (ms: number, s: Sound | Sound[]) => music.push(at(ms, sound(s)))
for (let k = 0; k < 6; k++) hit(k * 750, [note('keys', k % 2 ? 9 : 2, 0.22, { wet: 0.5, lp: 2400 }), ...(k % 2 ? [] : [note('keys', -10, 0.18, { wet: 0.5, lp: 1200 })])])

// ---- the picture -------------------------------------------------------------------------------------------------
const DOING_X = listX(2) + LW / 2, DONE_X = listX(4) + LW / 2, CAM_Y = 420, Z = 1.5
const PICK = 1900, MOVE = 2300, TRAVEL = 2200, LAND = MOVE + TRAVEL
// (during a morph it's the destination's card that's drawn, so the lifted look is handed to it as the move starts)
const lift = (id: string, on: boolean, ms: number) => parallel(...(on ? [set(id, 'lift', 1)] : []),
  set(id, 'scale', on ? 1.04 : 1, { duration: ms, ease: 'out' }), set(id, 'rotate', on ? 3.5 : 0, { duration: ms, ease: 'out' }),
  set(id, 'shadowY', on ? 22 : 1, { duration: ms, ease: 'out' }), set(id, 'shadowBlur', on ? 34 : 3, { duration: ms, ease: 'out' }), set(id, 'shadowOpacity', on ? 0.3 : 0.16, { duration: ms, ease: 'out' }))
const travel: [number, number, number, number] = [0.45, 0, 0.25, 1]
const picture = parallel(
  cursor.hide({ duration: 0 }),
  set('camera', 'zoom', Z), set('camera', 'cx', DOING_X), set('camera', 'cy', CAM_Y),
  set('world', 'opacity', 0), at(0, set('world', 'opacity', 1, { duration: 700, ease: 'out' })),
  // 0:01 the card is picked up: it lifts off the list and casts a soft shadow
  at(900, cursor.show({ duration: 200 }), cursor.move('board.van.title', { duration: 900 })),
  at(PICK, cursor.hold('board.van', MOVE - PICK), set('cursor', 'press', 1, { duration: 90 }), lift('board.van', true, 320), sound([note('tick', 2, 0.6), note('swell', -7, 0.15, { ms: 300 })])),
  // 0:02 the camera follows it across the board; Doing closes up, Done makes room
  at(MOVE, morph('board', 'boardB', { duration: TRAVEL, ease: travel }), set('camera', 'cx', DONE_X, { duration: TRAVEL, ease: travel }),
    cursor.hold('boardB.van', TRAVEL), sound([note('swell', 0, 0.22, { ms: TRAVEL - 200 }), note('pad', 2, 0.18, { ms: TRAVEL + 600 })])),
  at(MOVE, lift('boardB.van', true, 0)),
  at(LAND - 350, lift('boardB.van', false, 350)),
  // 0:04.5 it lands in Done; a check
  at(LAND, set('boardB.van', 'lift', 0), set('cursor', 'press', 0, { duration: 120 }), sound([note('thock', 0, 0.6), note('keys', 2, 0.35, { wet: 0.45 })])),
  at(LAND + 250, sequence(parallel(set('boardB.van.badge', 'opacity', 1, { duration: 120 }), set('boardB.van.badge', 'scale', 0.3)), set('boardB.van.badge', 'scale', 1, { duration: 500, ease: [0.2, 1.6, 0.4, 1] })),
    sound([note('bell', 14, 0.35, { wet: 0.5 }), note('pluck', 21, 0.25, { delay: 90, wet: 0.5 })])),
  at(LAND + 250, set('boardB.done.count', 'text', '4'), set('boardB.van.chips.chip0', 'fill', C.green, { duration: 300 })),
  at(LAND + 700, cursor.hide({ duration: 400 })),
  // 0:05.5 the board exhales
  at(LAND + 1000, camera.fit('boardB', { pad: 70, duration: 2600, ease: [0.3, 0, 0.15, 1] }),
    sound([note('swell', -12, 0.3, { ms: 1400 }), note('pad', -10, 0.35, { ms: 4200 }), note('pad', -3, 0.3, { ms: 4200 }), note('pad', 2, 0.25, { ms: 4200 }), note('pad', 6, 0.18, { ms: 4200 }), note('sub', -10, 0.35, { ms: 3000 })])),
  at(9600, set('world', 'opacity', 0, { duration: 700 })),
  at(10100, sign(1000)),
  ...music,
)

export default production({ size: [W, H], fps: 30, background: '#2b2f45', fonts: INTER, stage, script: picture, tail: 1300 })
