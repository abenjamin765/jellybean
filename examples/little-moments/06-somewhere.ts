// Little Moments 06 — "Somewhere else" (a holiday-rental moment). 12 s, WebGL depth.
// A listing card with a small photo of a cabin. The camera goes into the photo; the listing drifts away; the photo
// turns out to have depth: trees pass close by, the cabin glows far off. Then it gently becomes a listing again.
// The listing, the place and the picture are invented.
// Render: pnpm export examples/little-moments/06-somewhere.ts --mp4 --depth --out out/lm06
import { at, camera, column, cursor, group, parallel, path, production, rect, row, set, sound, text } from '../../src/author'
import { INTER } from '../../src/props'
import type { Node } from '../../src/model'
import { W, H, note, sign, signature } from './common'

const C = { page: '#f7f5f2', card: '#ffffff', ink: '#222220', muted: '#77736c', line: '#e8e4de', accent: '#2f6b4f',
  sky0: '#2b3550', sky1: '#5b5f86', dusk: '#d99a7a', hill: '#3c4a63', hill2: '#2f3b52', pine: '#1e2b2c', pine2: '#273836', pine3: '#121b1c', cabin: '#3a2a24', glow: '#ffc56b' }
const PX = 680, PY = 150, PW = 560, PH = 420 // the photo

// ---- the picture: five planes, flat until the camera goes in ---------------------------------------------------
const pine = (x: number, base: number, h: number, fill: string) => path({ x: x - h * 0.3, y: base - h, width: h * 0.6, height: h, fill,
  d: `M${h * 0.3} 0L${h * 0.48} ${h * 0.34}H${h * 0.4}L${h * 0.58} ${h * 0.66}H${h * 0.46}L${h * 0.6} ${h * 0.92}H${h * 0.34}V${h}H${h * 0.26}V${h * 0.92}H0L${h * 0.14} ${h * 0.66}H${h * 0.02}L${h * 0.2} ${h * 0.34}H${h * 0.12}Z` })
const plane = (id: string, ...kids: Node[]) => rect({ id, x: PX, y: PY, width: PW, height: PH, clip: true, fill: 'none', z: 0 }, ...kids)
// local coordinates inside the photo: 0…PW, 0…PH
const sky = rect({ id: 'sky', x: PX, y: PY, width: PW, height: PH, clip: true, fill: C.sky0 },
  rect({ x: -100, y: PH * 0.35, width: PW + 200, height: PH * 0.5, fill: C.dusk, opacity: 0.55, blur: 40 }),
  rect({ x: -50, y: PH * 0.15, width: PW + 100, height: PH * 0.35, fill: C.sky1, opacity: 0.6, blur: 30 }),
  ...Array.from({ length: 18 }, (_, i) => rect({ id: `star${i}`, x: (i * 97) % PW, y: 14 + ((i * 53) % 120), width: 2.5, height: 2.5, radius: 1.25, fill: '#ffffff', opacity: 0.4 + 0.4 * ((i * 7) % 3) / 2 })),
  path({ x: 0, y: PH * 0.5, width: PW, height: PH * 0.5, fill: C.hill, d: `M0 60C120 10 220 40 300 30C400 18 480 50 ${PW} 20V${PH * 0.5}H0Z` }))
const hills = plane('hills', path({ x: 0, y: PH * 0.6, width: PW, height: PH * 0.4, fill: C.hill2, d: `M0 40C90 20 160 60 260 40C360 20 450 50 ${PW} 30V${PH * 0.4}H0Z` }),
  ...[30, 70, 110, 420, 470, 520].map((x, i) => pine(x, PH * 0.72, 50 + (i % 3) * 12, C.pine2)))
const CABX = 300, CABY = PH * 0.78
const cabin = plane('cabin',
  rect({ id: 'halo', x: CABX - 90, y: CABY - 120, width: 180, height: 150, radius: 75, fill: C.glow, opacity: 0.28, blur: 26 }),
  path({ x: CABX - 56, y: CABY - 92, width: 112, height: 92, fill: C.cabin, d: 'M56 0L112 92H0Z' }),
  path({ x: CABX - 62, y: CABY - 98, width: 124, height: 100, d: 'M62 2L122 98M62 2L2 98', stroke: '#5a4236', strokeWidth: 5 }),
  rect({ id: 'window', x: CABX - 16, y: CABY - 50, width: 32, height: 50, fill: C.glow }),
  rect({ x: CABX - 1.5, y: CABY - 50, width: 3, height: 50, fill: C.cabin }),
  rect({ x: CABX - 70, y: CABY, width: 140, height: 6, fill: '#6b5a48', opacity: 0.6, blur: 2 }),
  rect({ id: 'spill', x: CABX - 40, y: CABY + 2, width: 80, height: 16, radius: 8, fill: C.glow, opacity: 0.35, blur: 6 }))
const ground = rect({ x: 0, y: PH * 0.8, width: PW, height: PH * 0.2, fill: '#1b2426' })
const mid = plane('mid', ground, ...[20, 90, 160, 440, 510, 545].map((x, i) => pine(x, PH * 0.9, 120 + (i % 2) * 40, C.pine)))
const near = plane('near', pine(-10, PH + 30, 380, C.pine3), pine(PW - 20, PH + 40, 420, C.pine3), pine(PW * 0.78, PH + 60, 300, C.pine3),
  rect({ x: -40, y: PH * 0.95, width: PW + 80, height: 60, fill: '#0e1516' }))

// ---- the listing card around it --------------------------------------------------------------------------------
const HEART = 'M12 21s-7.5-4.6-9.6-9.2C.8 8.2 2.9 4 6.9 4c2.2 0 3.7 1.2 5.1 3 1.4-1.8 2.9-3 5.1-3 4 0 6.1 4.2 4.5 7.8C19.5 16.4 12 21 12 21Z'
const STAR = 'M8 0l2.3 5 5.5.6-4.1 3.7 1.2 5.4L8 12 3.1 14.7l1.2-5.4L.2 5.6 5.7 5Z'
const card = rect({ id: 'card', x: PX - 24, y: PY - 24, width: PW + 48, height: PH + 230, radius: 30, fill: C.card, shadow: { y: 18, blur: 50, color: '#3b3125', opacity: 0.12 } })
const info = column({ id: 'info', x: PX, y: PY + PH + 26, width: PW, gap: 8 },
  row({ id: 'r1', width: 'fill', align: 'center' },
    text({ id: 'title', text: 'A-frame cabin in Halden Woods', font: { size: 26, weight: 600, letterSpacing: -0.3 }, fill: C.ink }), group({ width: 'fill', height: 1 }),
    row({ id: 'rating', gap: 6, align: 'center' }, path({ width: 16, height: 15, d: STAR, fill: C.ink }), text({ id: 'score', text: '4.96', font: { size: 20, weight: 500 }, fill: C.ink }))),
  text({ id: 'where', text: 'Hosted by Ingrid · 2 beds · lake 300 m', font: { size: 20, weight: 400 }, fill: C.muted }),
  text({ id: 'dates', text: '14–19 Mar', font: { size: 20, weight: 400 }, fill: C.muted }),
  row({ id: 'price', gap: 6, align: 'end' }, text({ text: '€182', font: { size: 22, weight: 700 }, fill: C.ink }), text({ text: 'night', font: { size: 20, weight: 400 }, fill: C.ink })))
const heart = path({ id: 'heart', x: PX + PW - 52, y: PY + 20, width: 24, height: 24, d: HEART, fill: '#00000040', stroke: '#ffffff', strokeWidth: 2.2, z: 0 })
const dots = row({ id: 'dots', x: PX + PW / 2 - 34, y: PY + PH - 26, gap: 8, z: 0 }, ...[1, 0.6, 0.6, 0.6, 0.6].map((o, i) => rect({ id: `d${i}`, width: 8, height: 8, radius: 4, fill: '#ffffff', opacity: o })))
// two neighbouring listings, half out of frame
const ghost = (id: string, x: number, tint: string) => group({ id },
  rect({ x: x - 24, y: PY - 24, width: PW + 48, height: PH + 230, radius: 30, fill: C.card, shadow: { y: 18, blur: 50, color: '#3b3125', opacity: 0.1 } }),
  rect({ x, y: PY, width: PW, height: PH, radius: 18, fill: tint }),
  rect({ x, y: PY + PH + 30, width: 340, height: 22, radius: 6, fill: C.line }), rect({ x, y: PY + PH + 66, width: 240, height: 18, radius: 6, fill: C.line }))

const stage = group({ id: 'stage' },
  group({ id: 'world' }, ghost('left', PX - 700, '#c9b79c'), ghost('right', PX + 700, '#9fb4b9'), card, sky, hills, cabin, mid, near, heart, dots, info),
  signature(C.ink))

// ---- choreography ---------------------------------------------------------------------------------------------
const LAYERS = { hills: 30, cabin: 70, mid: 150, near: 250 } as const
const cam = (cx: number, cy: number, zoom: number, ms: number, ease: [number, number, number, number] | 'house') => parallel(set('camera', 'cx', cx, { duration: ms, ease }), set('camera', 'cy', cy, { duration: ms, ease }), set('camera', 'zoom', zoom, { duration: ms, ease }))
const lift = (k: number, ms: number) => parallel(...Object.entries(LAYERS).map(([id, z]) => set(id, 'z', z * k, { duration: ms, ease: 'house' })))
const picture = parallel(
  cursor.hide({ duration: 0 }),
  camera.fit(['card', 'left', 'right'], { pad: -120, duration: 0 }),
  set('world', 'opacity', 0), at(0, set('world', 'opacity', 1, { duration: 800, ease: 'out' })),
  // 0:00–0:02 the listing, among others
  at(600, camera.fit('card', { pad: 160, duration: 1500, ease: 'house' })),
  // 0:02–0:05 into the photo: type and controls drift out, the edges go past the frame
  // (fit frames a box inside the frame; the photo has to cover it, so the zoom is set by hand: frame width / photo width)
  at(2100, cam(PX + PW / 2, PY + PH / 2, (W / PW) * 1.06, 2600, [0.55, 0, 0.2, 1])),
  at(2200, set('info', 'ty', 90, { duration: 1400, ease: 'in' }), set('info', 'opacity', 0, { duration: 900 }),
    set('heart', 'opacity', 0, { duration: 600 }), set('dots', 'opacity', 0, { duration: 600 }),
    set('left', 'tx', -300, { duration: 1600, ease: 'in' }), set('right', 'tx', 300, { duration: 1600, ease: 'in' }), set('left', 'opacity', 0, { duration: 1200 }), set('right', 'opacity', 0, { duration: 1200 })),
  // 0:05–0:09 depth: the planes part, the camera moves on through the trees; the cabin glows
  at(4600, lift(1, 2400)),
  at(4700, cam(PX + CABX, PY + CABY - 50, 5.4, 4200, [0.4, 0, 0.3, 1]), camera.orbit({ yaw: -9, pitch: 4, duration: 4200, ease: 'inOut' })),
  at(5200, set('halo', 'opacity', 0.55, { duration: 1600, ease: 'inOut' }), set('spill', 'opacity', 0.6, { duration: 1600 })),
  at(7000, set('halo', 'opacity', 0.42, { duration: 700 })), at(7700, set('halo', 'opacity', 0.58, { duration: 900 })),
  // 0:09–0:12 it resolves back into the listing
  at(8900, lift(0, 1600), camera.fit('card', { pad: 140, duration: 1900, ease: 'house' }), camera.orbit({ yaw: 0, pitch: 0, duration: 1900, ease: 'house' }),
    set('info', 'ty', 0, { duration: 1500, ease: 'out' }), set('info', 'opacity', 1, { duration: 1200 }), set('heart', 'opacity', 1, { duration: 900 }), set('dots', 'opacity', 1, { duration: 900 })),
  at(10900, set('world', 'opacity', 0, { duration: 700 })),
  at(11300, sign(1000)),
  // sound: evening air, a few crickets, a warm guitar-like line, the room tone of the cabin
  at(0, sound([note('pad', -5, 0.45, { ms: 5000 }), note('pad', 2, 0.35, { ms: 5000 })])),
  ...[0, 1, 2, 3].map((i) => at(1000 + i * 2400, sound(note('swell', 0, 0.22, { ms: 2600, pan: i % 2 ? 0.5 : -0.5 })))),
  ...Array.from({ length: 22 }, (_, i) => at(4300 + i * 230 + (i % 3) * 40, sound(note('tick', 14 + (i % 2) * 2, 0.16, { pan: ((i * 37) % 10) / 5 - 1, wet: 0.5 })))),
  ...[0, 4, 7, 11, 12, 11, 7, 4].map((n, i) => at(4700 + i * 420, sound(note('pluck', n - 5, 0.4, { wet: 0.45, pan: -0.2 })))),
  at(4700, sound([note('pad', -3, 0.5, { ms: 4500 }), note('pad', 4, 0.4, { ms: 4500 }), note('sub', -3, 0.35, { ms: 3000 })])),
  at(9000, sound([note('pad', -5, 0.4, { ms: 3200 }), note('keys', 7, 0.25, { wet: 0.5 })])),
  at(10400, sound(note('tap', 0, 0.4))),
)

export default production({ size: [W, H], fps: 30, background: C.page, fonts: INTER, stage, script: picture, tail: 1300 })
