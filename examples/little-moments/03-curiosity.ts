// Little Moments 03 — "Follow your curiosity" (a visual-discovery moment). 12 s.
// One picture of a reading nook; related pictures open out from behind it; the cursor falls for a lamp and follows
// it into a new constellation of lights; the old one drifts away; a mood board settles. Every picture is drawn here
// from shapes and blur (no photographs).
import { at, camera, column, cursor, group, parallel, path, production, rect, row, set, sound, text, withSound } from '../../src/author'
import { INTER } from '../../src/props'
import type { Node } from '../../src/model'
import { W, H, note, sign, signature } from './common'

const BG = '#fbfaf8', INK = '#211f1c'
let seed = 11
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]

// ---- pictures, drawn ------------------------------------------------------------------------------------------
type Kind = 'nook' | 'shelf' | 'lamp' | 'chair' | 'textile' | 'plant' | 'mug' | 'pendant' | 'candle' | 'string' | 'window' | 'sconce' | 'floorlamp'
const WALLS = ['#e9dfd0', '#d8cdbd', '#cfd6cc', '#e6d3c3', '#2e2a28', '#3b3631', '#d6dbe0']
const WARM = ['#f3c77a', '#f0b05a', '#ffd9a0']
const R = (x: number, y: number, w: number, h: number, fill: string, o: Partial<Node> = {}) => rect({ x, y, width: w, height: h, fill, ...o })
const disc = (cx: number, cy: number, r: number, fill: string, o: Partial<Node> = {}) => R(cx - r, cy - r, 2 * r, 2 * r, fill, { radius: r, ...o })
function picture(kind: Kind, w: number, h: number): Node[] {
  const dark = ['lamp', 'pendant', 'candle', 'string', 'sconce'].includes(kind)
  const wall = dark ? pick(WALLS.slice(4, 6)) : pick([...WALLS.slice(0, 4), WALLS[6]])
  const floor = dark ? '#221e1b' : pick(['#b89a7c', '#a98c70', '#c9b49b'])
  const out: Node[] = [R(0, 0, w, h, wall), R(0, h * 0.78, w, h * 0.22, floor)]
  const glow = (cx: number, cy: number, r: number, f = pick(WARM), o = 0.75) => disc(cx, cy, r, f, { opacity: o, blur: r * 0.45 })
  switch (kind) {
    case 'nook': // a window seat: pale window, cushion, books, a little lamp light
      out.push(R(w * 0.18, h * 0.1, w * 0.64, h * 0.46, '#eef3f5', { radius: 6 }), R(w * 0.18, h * 0.1, w * 0.64, h * 0.46, '#c9dbe3', { radius: 6, opacity: 0.4, blur: 18 }),
        R(w * 0.495, h * 0.1, 6, h * 0.46, wall), R(w * 0.18, h * 0.32, w * 0.64, 5, wall),
        R(w * 0.08, h * 0.56, w * 0.84, h * 0.24, '#8a6f58', { radius: 10 }), R(w * 0.12, h * 0.5, w * 0.76, h * 0.1, '#efe6d8', { radius: 14 }),
        R(w * 0.18, h * 0.43, w * 0.18, h * 0.1, '#c98d6b', { radius: 10 }), R(w * 0.62, h * 0.44, w * 0.16, h * 0.08, '#9fb39a', { radius: 10 }),
        ...[0, 1, 2].map((i) => R(w * 0.66, h * 0.62 + i * h * 0.04, w * 0.2, h * 0.035, ['#d4a373', '#7f8f73', '#c66b5b'][i], { radius: 2 })),
        glow(w * 0.86, h * 0.3, w * 0.22, WARM[0], 0.55))
      break
    case 'shelf': {
      for (let s = 0; s < 3; s++) {
        const y = h * (0.22 + s * 0.24); out.push(R(w * 0.06, y, w * 0.88, 6, '#8c6c52'))
        let x = w * 0.1; while (x < w * 0.86) { const bw = 10 + rnd() * 16, bh = h * (0.11 + rnd() * 0.07); out.push(R(x, y - bh, bw, bh, pick(['#c66b5b', '#d9a05b', '#6f8a7a', '#3f4f6b', '#e8dcc6', '#a1866f']), { radius: 2 })); x += bw + 2 }
      }
      break
    }
    case 'lamp': case 'floorlamp':
      out.push(glow(w * 0.5, h * 0.32, w * 0.5), R(w * 0.48, h * 0.38, 5, h * 0.42, '#b58a52'),
        path({ x: w * 0.28, y: h * 0.18, width: w * 0.44, height: h * 0.2, d: `M${w * 0.1} 0H${w * 0.34}L${w * 0.44} ${h * 0.2}H0Z`, fill: '#f6d9a8' }),
        R(w * 0.38, h * 0.78, w * 0.24, 8, '#b58a52', { radius: 4 }))
      break
    case 'pendant':
      out.push(R(w * 0.495, 0, 3, h * 0.3, '#776a5c'), glow(w * 0.5, h * 0.5, w * 0.42), disc(w * 0.5, h * 0.4, w * 0.16, '#fbe2b0'),
        path({ x: w * 0.3, y: h * 0.28, width: w * 0.4, height: h * 0.14, d: `M${w * 0.12} 0H${w * 0.28}L${w * 0.4} ${h * 0.14}H0Z`, fill: '#2b2622' }))
      break
    case 'candle':
      out.push(glow(w * 0.5, h * 0.42, w * 0.3, WARM[1], 0.8), R(w * 0.42, h * 0.5, w * 0.16, h * 0.28, '#efe4cf', { radius: 4 }), disc(w * 0.5, h * 0.46, 7, '#ffe8b0'))
      break
    case 'string':
      for (let i = 0; i < 9; i++) { const x = w * (0.06 + i * 0.11), y = h * (0.28 + 0.1 * Math.sin(i * 0.9)); out.push(glow(x, y, 18, WARM[i % 3], 0.8), disc(x, y, 5, '#fff3d6')) }
      out.push(path({ x: 0, y: 0, width: w, height: h, d: `M0 ${h * 0.24}Q${w * 0.5} ${h * 0.42} ${w} ${h * 0.22}`, stroke: '#5e5146', strokeWidth: 2 }))
      break
    case 'sconce':
      out.push(glow(w * 0.5, h * 0.38, w * 0.38), R(w * 0.44, h * 0.42, w * 0.12, h * 0.12, '#c8a26a', { radius: 6 }), disc(w * 0.5, h * 0.36, w * 0.1, '#fff0cc'))
      break
    case 'window':
      out.push(R(w * 0.2, h * 0.12, w * 0.6, h * 0.55, '#fff4dc', { radius: 4 }), R(w * 0.2, h * 0.12, w * 0.6, h * 0.55, WARM[0], { opacity: 0.35, blur: 20 }),
        R(w * 0.495, h * 0.12, 5, h * 0.55, wall), R(w * 0.2, h * 0.38, w * 0.6, 5, wall), R(w * 0.24, h * 0.78, w * 0.5, h * 0.08, '#fff4dc', { opacity: 0.4, blur: 8 }))
      break
    case 'chair':
      out.push(R(w * 0.2, h * 0.36, w * 0.6, h * 0.34, pick(['#b86a4b', '#6e8b74', '#d8b48a']), { radius: 26 }), R(w * 0.14, h * 0.5, w * 0.72, h * 0.22, '#00000018', { radius: 20 }),
        R(w * 0.26, h * 0.7, 8, h * 0.1, '#5a4636'), R(w * 0.7, h * 0.7, 8, h * 0.1, '#5a4636'))
      break
    case 'textile':
      for (let i = 0; i < 9; i++) out.push(R(0, h * (i / 9), w, h / 18, pick(['#d9a05b', '#c66b5b', '#efe6d8', '#6f8a7a']), { opacity: 0.9 }))
      break
    case 'plant':
      out.push(...[0, 1, 2, 3, 4].map((i) => R(w * (0.3 + 0.08 * i - 0.08), h * (0.2 + 0.05 * (i % 2)), w * 0.18, h * 0.34, ['#5f8c62', '#7aa36f', '#4e7a55'][i % 3], { radius: w * 0.09 })),
        R(w * 0.34, h * 0.58, w * 0.32, h * 0.2, '#c98d6b', { radius: 8 }))
      break
    case 'mug':
      out.push(R(w * 0.32, h * 0.46, w * 0.3, h * 0.26, '#efe6d8', { radius: 10 }), path({ x: w * 0.6, y: h * 0.5, width: 30, height: 40, d: 'M2 4C26 4 26 34 2 34', stroke: '#efe6d8', strokeWidth: 7 }),
        R(w * 0.36, h * 0.3, 4, h * 0.12, '#ffffff', { opacity: 0.5, blur: 4 }))
      break
  }
  return out
}

/** A pin: a rounded card with a picture, a hover veil and (on a few) a Save pill. */
const card = (id: string, kind: Kind, w: number, h: number, save = false): Node => rect({ id, width: w, height: h, radius: 20, fill: '#eee', clip: true },
  group({ id: 'pic' }, ...picture(kind, w, h)),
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
