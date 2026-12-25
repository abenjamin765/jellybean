// Little Moments 05 — "A thousand little memories" (a photo-library moment). 12 s.
// One photograph fills the screen. The camera pulls away: it joins a day, the day a month, the months three years,
// a thousand pictures in order. One of them catches the light; the camera travels back through the collection until
// that memory fills the screen. One quiet piano note. The pictures are stock photographs (Pexels).
import { at, cursor, group, image, parallel, production, rect, set, sound, text } from '../../src/author'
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
// each tile is a photograph (Pexels, see photos/CREDITS.md), small copies in photos/t; the season picks from its own set
const P = 'examples/little-moments/photos/'
const SEASON = [
  ['m-snow', 'm-snow2', 'm-latte', 'm-rain', 'm-rain2', 'm-fire', 'candle1', 'fairy1', 'stove1', 'lamp3'], // winter
  ['m-flowers', 'm-flowers2', 'm-straw', 'm-bike', 'm-bike2', 'green', 'nook', 'court', 'lemon', 'm-latte2'], // spring
  ['m-lake', 'm-lake2', 'm-dog', 'm-dogs', 'm-sail', 'm-umbrella', 'ocean', 'van1', 'lis1', 'lis2'], // summer
  ['m-leaves', 'm-leaves2', 'm-fire2', 'cabin4', 'nook4', 'lib2', 'pend3', 'stove2', 'cabin1', 'ocean2'], // autumn
]
const season = (m: number) => SEASON[Math.floor(((m + 1) % 12) / 3)]
const tile = (m: number) => { const l = season(m); return [image({ src: `${P}t/${l[Math.floor(rnd() * l.length)]}.jpg`, width: T, height: T })] }
const SEA = [image({ src: P + 'm-beach.jpg', width: T, height: T })] // the opening memory: a day at the sea
const CAKE = [image({ src: P + 'm-cake.jpg', width: T, height: T })] // the one that catches the light: a birthday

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
        ...(hero ? SEA : light ? CAKE : tile(m))))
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
