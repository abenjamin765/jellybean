// Little Moments 05 — "A thousand little memories" (a photo-library moment). 12 s.
// One photograph fills the screen. The camera pulls away: it joins a day, the day a month, the months three years,
// a thousand pictures in order. One of them catches the light; the camera travels back through the collection until
// that memory fills the screen. One quiet piano note. Every picture is drawn here; none is a photograph.
import { at, cursor, group, parallel, path, production, rect, set, sound, text } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Ease, Node } from '../../src/model'
import { W, H, note, sign, signature } from './common'

const BG = '#ffffff', INK = '#1c1c1e'
let seed = 5
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)

// ---- the library: 3 years × 12 months × (4 columns × 7 rows) of square tiles ---------------------------------
const T = 200, G = 4, COLS = 48, ROWS = 7
const YEAR_H = ROWS * (T + G) + 420, LEFT = 0, TOP = 0
const YEARS = [2023, 2024, 2025]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// seasonal light: winter blue-grey, spring green, summer warm, autumn amber
const SEASON = [['#c9d6e3', '#8aa1b8', '#eef2f6'], ['#cfe5c8', '#7fae7a', '#f5ecd8'], ['#ffd9a3', '#4fa3c7', '#f2c27c'], ['#f0b67a', '#a8613a', '#e9d2b4']]
const season = (m: number) => SEASON[Math.floor(((m + 1) % 12) / 3)]
const R = (x: number, y: number, w: number, h: number, fill: string, o: Partial<Node> = {}) => rect({ x, y, width: w, height: h, fill, ...o })

/** A small picture, drawn in a 200 px square: one of a few kinds, tinted by its season. */
function tile(m: number, k: number): Node[] {
  const [a, b, c] = season(m), kind = Math.floor(rnd() * 6), j = rnd()
  switch (kind) {
    case 0: return [R(0, 0, T, T, a), R(0, T * (0.55 + 0.1 * j), T, T, b), R(T * (0.2 + 0.5 * j), T * 0.2, 36, 36, c, { radius: 18 })] // horizon
    case 1: return [R(0, 0, T, T, b), R(T * 0.3, T * 0.25, T * 0.4, T * 0.5, c, { radius: T * 0.2 }), R(T * 0.38, T * 0.12, T * 0.24, T * 0.24, a, { radius: T * 0.12 })] // portrait
    case 2: return [R(0, 0, T, T, c), R(T * 0.15, T * 0.15, T * 0.7, T * 0.7, '#ffffff', { radius: T * 0.35 }), R(T * 0.3, T * 0.3, T * 0.4, T * 0.4, a, { radius: T * 0.2 })] // a plate, from above
    case 3: return [R(0, 0, T, T, '#2a2f3a'), ...[0, 1, 2].map((i) => R(T * (0.1 + 0.3 * i), T * (0.35 - 0.1 * (i % 2)), T * 0.22, T * 0.65, '#3d4554')), R(T * 0.62, T * 0.45, 10, 10, a, { radius: 5 })] // town at night
    case 4: return [R(0, 0, T, T, a), ...[0, 1, 2, 3].map((i) => R(T * (0.08 + 0.23 * i), T * (0.4 + 0.15 * ((i + k) % 2)), T * 0.18, T * 0.6, b, { radius: T * 0.09 }))] // trees
    default: return [R(0, 0, T, T, c), R(0, T * 0.7, T, T * 0.3, b), R(T * 0.55, T * 0.42, T * 0.2, T * 0.3, a, { radius: 6 })] // a room
  }
}

// The opening memory: an evening at the sea, two small figures on the sand.
const SEA: Node[] = [
  R(0, 0, T, T * 0.5, '#f5b48a'), R(0, 0, T, T * 0.3, '#e88a7a', { opacity: 0.55, blur: 8 }),
  R(T * 0.38, T * 0.32, T * 0.24, T * 0.24, '#ffe3b0', { radius: T * 0.12, blur: 1.5 }), R(T * 0.25, T * 0.3, T * 0.5, T * 0.3, '#ffd59a', { radius: T * 0.15, opacity: 0.4, blur: 10 }),
  R(0, T * 0.5, T, T * 0.22, '#6f8fb3'), R(T * 0.3, T * 0.5, T * 0.4, 3, '#ffe3b0', { opacity: 0.8 }), R(T * 0.4, T * 0.56, T * 0.2, 2, '#ffe3b0', { opacity: 0.6 }),
  R(0, T * 0.72, T, T * 0.28, '#e9c9a1'), R(0, T * 0.72, T, 5, '#f6e4cc', { opacity: 0.8 }),
  // two figures walking, hand in hand (silhouettes)
  path({ x: T * 0.42, y: T * 0.545, width: 40, height: 44, fill: '#3b2f33', d:
    'M6 0a4.6 4.6 0 1 1 0 9.2A4.6 4.6 0 0 1 6 0ZM2 11h8l2 10 7 3-1 2-8-2-1 6 3 14h-3l-4-12-2 12H0l1-15-1-8Z' }),
  path({ x: T * 0.5, y: T * 0.575, width: 30, height: 38, fill: '#3b2f33', d:
    'M15 0a4 4 0 1 1 0 8a4 4 0 0 1 0-8ZM11 9.5h8l3 9-1 6 1 12h-3l-2-10-2 10h-3l1-13-4 1-6-1 1-2 6 0Z' }),
]
// The memory that catches the light: a birthday candle in a dark room.
const CAKE: Node[] = [
  R(0, 0, T, T, '#231c1a'), R(T * 0.15, T * 0.1, T * 0.7, T * 0.7, '#f6b25a', { radius: T * 0.35, opacity: 0.45, blur: 22 }),
  R(T * 0.22, T * 0.58, T * 0.56, T * 0.22, '#f3e2cf', { radius: 10 }), R(T * 0.22, T * 0.58, T * 0.56, 10, '#e7a7b0', { radius: 5 }),
  R(T * 0.1, T * 0.8, T * 0.8, 6, '#5a463c', { radius: 3 }),
  R(T * 0.485, T * 0.42, 6, T * 0.16, '#a6d1e6', { radius: 2 }), R(T * 0.47, T * 0.33, 12, 20, '#ffd27a', { radius: 6, blur: 1 }), R(T * 0.475, T * 0.36, 7, 10, '#fff3d1', { radius: 3.5 }),
  R(T * 0.12, T * 0.38, 22, 22, '#3a2c28', { radius: 11 }), R(T * 0.74, T * 0.36, 26, 26, '#3a2c28', { radius: 13 }),
]

const HERO = { y: 2, m: 7, c: 1, r: 3 } // Aug 2025
const LIGHT = { y: 1, m: 11, c: 2, r: 5 } // Dec 2024
const tiles: Node[] = [], labels: Node[] = []
const at_ = (y: number, m: number, c: number, r: number) => ({ x: LEFT + (m * 4 + c) * (T + G), y: TOP + y * YEAR_H + 360 + r * (T + G) })
YEARS.forEach((yr, y) => {
  labels.push(text({ id: `y${yr}`, x: LEFT, y: TOP + y * YEAR_H, text: String(yr), font: { size: 240, weight: 700, letterSpacing: -6 }, fill: INK }))
  MONTHS.forEach((mo, m) => {
    labels.push(text({ id: `m${yr}_${m}`, x: LEFT + m * 4 * (T + G), y: TOP + y * YEAR_H + 290, text: mo, font: { size: 48, weight: 600 }, fill: '#8e8e93' }))
    for (let c = 0; c < 4; c++) for (let r = 0; r < ROWS; r++) {
      const p = at_(y, m, c, r), hero = y === HERO.y && m === HERO.m && c === HERO.c && r === HERO.r, light = y === LIGHT.y && m === LIGHT.m && c === LIGHT.c && r === LIGHT.r
      tiles.push(rect({ id: hero ? 'hero' : light ? 'light' : `t${y}_${m}_${c}_${r}`, x: p.x, y: p.y, width: T, height: T, clip: true, fill: '#eee' },
        ...(hero ? SEA : light ? CAKE : tile(m, c + r))))
    }
  })
})
const heroP = at_(HERO.y, HERO.m, HERO.c, HERO.r), lightP = at_(LIGHT.y, LIGHT.m, LIGHT.c, LIGHT.r)
const glint = rect({ id: 'glint', x: lightP.x - 6, y: lightP.y - 6, width: T + 12, height: T + 12, radius: 6, fill: 'none', stroke: '#ffd27a', strokeWidth: 6, opacity: 0, blur: 3 })
const halo = rect({ id: 'halo', x: lightP.x - 60, y: lightP.y - 60, width: T + 120, height: T + 120, radius: 60, fill: '#ffd27a', opacity: 0, blur: 30 })

const stage = group({ id: 'stage' }, group({ id: 'world' }, halo, group({ id: 'lib' }, ...labels, ...tiles), glint), signature(INK))

// ---- the camera: from one tile to the whole library and back ---------------------------------------------------
const FILL = W / T // the tile fills the frame's width
const ALL = { cx: LEFT + (COLS * (T + G)) / 2, cy: TOP + (3 * YEAR_H) / 2 - 120, zoom: 0.19 }
const cam = (cx: number, cy: number, zoom: number, ms: number, ease: Ease): Cue =>
  parallel(set('camera', 'cx', cx, { duration: ms, ease }), set('camera', 'cy', cy, { duration: ms, ease }), set('camera', 'zoom', zoom, { duration: ms, ease }))
// (The camera zooms geometrically and pans in step with the scale, so each pull is one move.)
const H0 = { cx: heroP.x + T / 2, cy: heroP.y + T / 2, zoom: FILL * 1.02 }
const L0 = { cx: lightP.x + T / 2, cy: lightP.y + T / 2, zoom: FILL * 1.02 }

const picture = parallel(
  cursor.hide({ duration: 0 }),
  set('camera', 'cx', H0.cx), set('camera', 'cy', H0.cy), set('camera', 'zoom', H0.zoom),
  set('world', 'opacity', 0), at(0, set('world', 'opacity', 1, { duration: 900, ease: 'out' })),
  // 0:00–0:03 the photograph; a slow pull
  at(400, cam(H0.cx, H0.cy, H0.zoom * 0.7, 2200, [0.4, 0, 0.6, 1])),
  // 0:03–0:06 it joins the grid; days, months, years
  at(2600, cam(ALL.cx, ALL.cy, ALL.zoom, 3300, [0.45, 0, 0.3, 1])),
  // 0:06–0:10 one photograph catches the light; the camera travels back to it
  at(6100, set('halo', 'opacity', 0.9, { duration: 500, ease: 'out' }), set('glint', 'opacity', 1, { duration: 400, ease: 'out' })),
  at(6100, sound([note('bell', 19, 0.18, { wet: 0.7 }), note('bell', 26, 0.1, { wet: 0.8, delay: 120 })])),
  at(6500, cam(L0.cx, L0.cy, L0.zoom, 3000, [0.5, 0, 0.2, 1])),
  at(8900, set('halo', 'opacity', 0, { duration: 700 }), set('glint', 'opacity', 0, { duration: 500 })),
  at(9550, sound(note('keys', -5, 0.55, { wet: 0.55, ms: 3600 }))),
  at(10700, set('world', 'opacity', 0, { duration: 800, ease: 'inOut' })),
  at(11100, sign(1000)),
  // the room tone: a soft pad, a few notes rising as the years open out, a hush on the way back
  at(0, sound([note('pad', -12, 0.5, { ms: 6000 }), note('pad', -5, 0.4, { ms: 6000 })])),
  ...[0, 2, 4, 7, 9, 12].map((n, i) => at(2700 + i * 520, sound(note('keys', n + 7, 0.14 + i * 0.015, { wet: 0.6, pan: i % 2 ? 0.3 : -0.3 })))),
  at(6000, sound([note('pad', -7, 0.45, { ms: 5000 }), note('pad', 0, 0.35, { ms: 5000 })])),
  at(6500, sound(note('swell', 0, 0.35, { ms: 2800 }))),
)

export default production({ size: [W, H], fps: 30, background: BG, fonts: INTER, stage, script: picture, tail: 1300 })
