// Little Moments 03 — "Follow your curiosity" (a visual-discovery moment). 12 s.
// One picture of a reading nook; related pictures open out from behind it; the cursor falls for a lamp and follows
// it into a new constellation of lights; the old one drifts away; a mood board settles. The pictures are stock
// photographs (Pexels).
import { at, camera, column, cursor, group, image, parallel, production, rect, row, set, sound, text, withSound } from '../../src/author'
import { INTER } from '../../src/props'
import type { Node } from '../../src/model'
import { W, H, note, sign, signature } from './common'

const BG = '#fbfaf8', INK = '#211f1c'

// ---- pictures: photographs (Pexels, see photos/CREDITS.md), a few per kind, handed out in turn ------------------
type Kind = 'nook' | 'shelf' | 'lamp' | 'chair' | 'textile' | 'plant' | 'mug' | 'pendant' | 'candle' | 'string' | 'window' | 'sconce' | 'floorlamp'
const PHOTOS: Record<Kind, string[]> = {
  nook: ['nook'], shelf: ['lib1', 'nook6', 'lib2'], lamp: ['lamp2'], floorlamp: ['lamp3', 'lamp1'], chair: ['nook4', 'nook5', 'nook2'],
  textile: ['nook8', 'nook3'], plant: ['nook7', 'green'], mug: ['m-latte', 'm-latte2'], window: ['court', 'nook2'],
  pendant: ['pend1', 'pend3'], candle: ['candle1', 'candle2'], string: ['fairy1'], sconce: ['lamp5', 'pend2'],
}
const used: Partial<Record<Kind, number>> = {}
const photo = (kind: Kind, w: number, h: number) => { const l = PHOTOS[kind], i = (used[kind] = (used[kind] ?? -1) + 1) % l.length
  return image({ src: `examples/little-moments/photos/${l[i]}.jpg`, width: w, height: h }) }

/** A pin: a rounded card with a picture, a hover veil and (on a few) a Save pill. */
const card = (id: string, kind: Kind, w: number, h: number, save = false): Node => rect({ id, width: w, height: h, radius: 20, fill: '#eee', clip: true },
  group({ id: 'pic' }, photo(kind, w, h)),
  rect({ id: 'veil', x: 0, y: 0, width: w, height: h, fill: '#000000', opacity: 0 }),
  ...(save ? [row({ id: 'save', kind: 'rect', x: w - 104, y: 14, pad: [10, 18, 10, 18], radius: 99, fill: INK, opacity: 0 },
    text({ id: 'l', text: 'Save', font: { size: 17, weight: 600 }, fill: '#ffffff' }))] : []))

// ---- constellation A: around the nook ------------------------------------------------------------------------
const CW = 236, GAP = 22
const colA = (k: number, kinds: [Kind, number][]) => column({ id: `a${k}`, gap: GAP }, ...kinds.map(([kd, hh], i) => card(`a${k}_${i}`, kd, CW, hh, kd === 'lamp')))
const A = row({ id: 'A', x: W / 2 - (5 * CW + 4 * GAP) / 2, y: 40, gap: GAP, align: 'start' },
  colA(0, [['textile', 300], ['chair', 260], ['plant', 330]]),
  colA(1, [['shelf', 340], ['mug', 240], ['window', 300]]),
  column({ id: 'a2', gap: GAP }, card('hero', 'nook', CW, 360, true), card('a2_1', 'plant', CW, 280), card('a2_2', 'textile', CW, 260)),
  colA(3, [['lamp', 320], ['shelf', 300], ['chair', 280]]),
  colA(4, [['chair', 250], ['textile', 340], ['mug', 300]]))

// ---- constellation B: lights, far to the right ----------------------------------------------------------------
const BX = 2300
const colB = (k: number, kinds: [Kind, number][]) => column({ id: `b${k}`, gap: GAP }, ...kinds.map(([kd, hh], i) => card(`b${k}_${i}`, kd, CW, hh)))
const board = column({ id: 'board', kind: 'rect', x: BX - 60, y: -40, pad: [40, 50, 50, 50], gap: 26, radius: 32, fill: '#ffffff', opacity: 0,
  shadow: { y: 20, blur: 60, color: '#3a3128', opacity: 0.1 },
  states: { settled: { '': { layout: { gap: 20 } }, 'B': { layout: { gap: 14 } } } } },
  column({ id: 'head', gap: 6 }, text({ id: 'title', text: 'Evening light', font: { size: 40, weight: 700, letterSpacing: -0.8 }, fill: INK }),
    text({ id: 'count', text: '10 pins', font: { size: 19, weight: 500 }, fill: '#8b847a' })),
  row({ id: 'B', gap: GAP, align: 'start' },
    colB(0, [['candle', 280], ['window', 320]]),
    colB(1, [['pendant', 330], ['sconce', 270]]),
    column({ id: 'b2', gap: GAP }, card('chosen', 'lamp', CW, 320), card('b2_1', 'candle', CW, 280)),
    colB(3, [['string', 240], ['floorlamp', 360]]),
    colB(4, [['sconce', 300], ['pendant', 300]])))

const stage = group({ id: 'stage' }, group({ id: 'world' }, A, board), signature(INK))

// ---- choreography --------------------------------------------------------------------------------------------
const aCards = [...[0, 1, 3, 4].flatMap((k) => [0, 1, 2].map((i) => `a${k}_${i}`)), 'a2_1', 'a2_2']
const bCards = ['b0_0', 'b0_1', 'b1_0', 'b1_1', 'b2_1', 'b3_0', 'b3_1', 'b4_0', 'b4_1']
// where things sit (stage space) — measured once from the laid-out scene is overkill here: the hero is column 2
const HERO = { x: W / 2, y: 40 + 180 }
const picture_ = parallel(
  set('signature', 'opacity', 0),
  // start: only the hero, a little larger, centred; everything else waits behind it
  ...aCards.map((id) => set(id, 'opacity', 0)), ...bCards.map((id) => set(id, 'opacity', 0)), set('head', 'opacity', 0),
  set('camera', 'zoom', 1.5), set('camera', 'cy', HERO.y + 20),
  set('hero', 'opacity', 0), at(150, set('hero', 'opacity', 1, { duration: 600, ease: 'out' })),
  // 0:00–0:02 the cursor arrives and rests on it
  cursor.hide({ duration: 0 }),
  at(500, cursor.show({ duration: 300 }), cursor.move('hero', { duration: 900 })),
  at(1350, set('hero.veil', 'opacity', 0.12, { duration: 250 }), set('hero.save', 'opacity', 1, { duration: 250 })),
  at(1350, sound(note('tick', -6, 0.5))),
  // 0:02–0:05 it opens: the picture grows a little, and related pictures come out from behind it
  at(2000, withSound(cursor.click('hero.pic'), note('tap', 0, 0.8))),
  // the hero is lifted (drawn above the scene) while the others come out from behind it
  at(2150, set('hero', 'lift', 1)), at(3700, set('hero', 'lift', 0)),
  at(2150, set('hero.veil', 'opacity', 0, { duration: 300 }), set('hero.save', 'opacity', 0, { duration: 300 }),
    set('camera', 'zoom', 0.92, { duration: 2600, ease: 'house' }), set('camera', 'cy', H / 2 + 60, { duration: 2600, ease: 'house' })),
  ...aCards.map((id, k) => {
    const col = Number(id[1]), i = Number(id[3] ?? 0), dx = (2 - (Number.isNaN(col) ? 2 : col)) * (CW + GAP), dy = -i * 280
    const t = 2250 + (Math.abs(dx) / 258) * 160 + i * 110 + (k % 3) * 30
    return at(t, set(id, 'tx', dx), set(id, 'ty', dy), set(id, 'scale', 0.7),
      set(id, 'opacity', 1, { duration: 350 }), set(id, 'tx', 0, { duration: 900, ease: [0.2, 0.8, 0.25, 1] }), set(id, 'ty', 0, { duration: 900, ease: [0.2, 0.8, 0.25, 1] }),
      set(id, 'scale', 1, { duration: 900, ease: [0.2, 0.8, 0.25, 1] }), sound(note('pop', [0, 3, 7, 10, 12][k % 5] + (k > 7 ? 5 : 0), 0.22, { pan: (col - 2) * 0.3 })))
  }),
  at(2200, sound([note('pad', -5, 0.6, { ms: 3800 }), note('pad', 2, 0.5, { ms: 3800 }), note('pad', 7, 0.4, { ms: 3800 })])),
  // 0:05–0:09 one picture catches the cursor; the camera follows it into a constellation of lights
  at(4600, cursor.move('a3_0', { duration: 700 })),
  at(5300, set('a3_0.veil', 'opacity', 0.12, { duration: 200 }), set('a3_0.save', 'opacity', 1, { duration: 200 }), sound(note('tick', -3, 0.5))),
  at(5700, withSound(cursor.click('a3_0.pic'), note('tap', 2, 0.8)), set('a3_0.veil', 'opacity', 0, { duration: 250 }), set('a3_0.save', 'opacity', 0, { duration: 250 })),
  at(5850, cursor.hide({ duration: 300 })),
  at(5850, camera.fit('a3_0', { pad: 220, duration: 900, ease: 'inOut' })), // the next fit takes over mid-move
  // the old collection drifts back and away; the lamp travels to the heart of the new one
  at(6300, set('A', 'opacity', 0, { duration: 1500, ease: 'inOut' }), set('A', 'scale', 0.8, { duration: 1700, ease: 'inOut' })),
  at(6450, camera.fit('chosen', { pad: 260, duration: 1500, ease: 'house' }), sound(note('swell', 0, 0.8, { ms: 1300 }))),
  at(6400, set('board', 'opacity', 1, { duration: 0 }), set('board', 'so', 0)),
  ...bCards.map((id, k) => at(7050 + k * 80, set(id, 'scale', 0.6), set(id, 'opacity', 1, { duration: 400 }), set(id, 'scale', 1, { duration: 800, ease: [0.2, 0.8, 0.25, 1] }),
    sound(note('pop', [12, 15, 19, 22, 24, 19, 15, 22, 24][k], 0.18, { pan: k % 2 ? 0.35 : -0.35 })))),
  at(7600, sound([note('pad', 0, 0.6, { ms: 4200 }), note('pad', 4, 0.5, { ms: 4200 }), note('pad', 9, 0.4, { ms: 4200 }), note('sub', 0, 0.5, { ms: 2200 })])),
  // 0:09–0:12 a mood board settles: the board's paper comes up under it, a title, everything tightens
  at(8300, camera.fit('board', { pad: 70, duration: 1500, ease: 'house' })),
  at(8700, set('board', 'so', 1, { duration: 700 }), set('head', 'opacity', 1, { duration: 600 }), state_('board', 'settled', 900)),
  at(9500, sound([note('keys', 12, 0.4, { wet: 0.5 }), note('keys', 16, 0.3, { wet: 0.5 }), note('keys', 19, 0.28, { wet: 0.5 })])),
  at(10500, set('world', 'opacity', 0, { duration: 700 })),
  at(10900, sign(1000)),
)
function state_(t: string, name: string, ms: number) { return { action: 'state' as const, target: t, state: name, duration: ms } }

export default production({ size: [W, H], fps: 30, background: BG, fonts: INTER, stage, script: picture_, tail: 1300 })
