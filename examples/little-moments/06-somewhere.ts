// Little Moments 06 — "Somewhere else" (a holiday-rental moment). 12 s, WebGL depth.
// A listing card with a photo of a cabin. The camera goes into the photo; the listing drifts away; the photo turns
// out to be a stack of photographs in depth: the camera swings round, and the top ones lift off one by one, the cabin,
// the stove, the night sky. Then the last settles into the listing. The listing is invented; the photos are stock (Pexels).
// Render: pnpm export examples/little-moments/06-somewhere.ts --mp4 --depth --out out/lm06
import { at, camera, column, cursor, group, image, parallel, path, production, rect, row, set, sound, text } from '../../src/author'
import { INTER } from '../../src/props'
import type { Node } from '../../src/model'
import { W, H, note, sign, signature } from './common'

const C = { page: '#f7f5f2', card: '#ffffff', ink: '#222220', muted: '#77736c', line: '#e8e4de', accent: '#2f6b4f',
  sky0: '#2b3550', sky1: '#5b5f86', dusk: '#d99a7a', hill: '#3c4a63', hill2: '#2f3b52', pine: '#1e2b2c', pine2: '#273836', pine3: '#121b1c', cabin: '#3a2a24', glow: '#ffc56b' }
const PX = 680, PY = 150, PW = 560, PH = 420 // the photo

// ---- the listing's photographs (Pexels, see photos/CREDITS.md): a stack, flat until the camera goes in ------------
const P = 'examples/little-moments/photos/'
const GALLERY = ['cabin2', 'stove1', 'stove2', 'cabin5'] // top (the cover) to bottom
const photos = GALLERY.map((f, i) => image({ id: `p${i}`, src: `${P}${f}.jpg`, x: PX, y: PY, width: PW, height: PH, radius: 18, z: 0,
  shadow: { y: 24, blur: 50, color: '#000000', opacity: 0.28 } })).reverse() // drawn bottom first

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
  image({ x, y: PY, width: PW, height: PH, radius: 18, src: `${P}${tint}.jpg` }),
  rect({ x, y: PY + PH + 30, width: 340, height: 22, radius: 6, fill: C.line }), rect({ x, y: PY + PH + 66, width: 240, height: 18, radius: 6, fill: C.line }))

const stage = group({ id: 'stage' },
  group({ id: 'world' }, ghost('left', PX - 700, 'cabin4'), ghost('right', PX + 700, 'cabin3'), card, ...photos, heart, dots, info),
  signature(C.ink))

// ---- choreography ---------------------------------------------------------------------------------------------
const cam = (cx: number, cy: number, zoom: number, ms: number, ease: [number, number, number, number] | 'house') => parallel(set('camera', 'cx', cx, { duration: ms, ease }), set('camera', 'cy', cy, { duration: ms, ease }), set('camera', 'zoom', zoom, { duration: ms, ease }))
const LIFT = 4600, FLIP = [6300, 7200, 8100], BACK = 9000
// the stack parts in depth: each photo on its own plane, the cover nearest
const part = GALLERY.map((_, i) => at(LIFT, set(`p${i}`, 'z', 60 + (GALLERY.length - 1 - i) * 140, { duration: 1500, ease: 'house' }), set(`p${i}`, 'tx', i * 44, { duration: 1500, ease: 'house' }), set(`p${i}`, 'ty', i * 22, { duration: 1500, ease: 'house' })))
// the top photo lifts off toward the viewer and away, and the next is the picture; the dots follow
const flip = (i: number, ms: number) => at(ms, set(`p${i}`, 'z', 520, { duration: 800, ease: 'in' }), set(`p${i}`, 'tx', -760, { duration: 800, ease: 'in' }), set(`p${i}`, 'rotate', -10, { duration: 800, ease: 'in' }),
  set(`p${i}`, 'opacity', 0, { duration: 300, ease: 'in' }), set(`d${i}`, 'opacity', 0.6, { duration: 300 }), set(`d${i + 1}`, 'opacity', 1, { duration: 300 }),
  sound([note('swell', 7 + i * 2, 0.22, { ms: 500 }), note('pluck', [12, 14, 16][i], 0.32, { wet: 0.5, delay: 260 })]))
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
  // 0:05–0:09 depth: the photo is a stack of photographs; they part, the camera swings round, the top ones lift off one by one
  ...part,
  at(LIFT + 100, cam(PX + PW / 2 + 40, PY + PH / 2 + 10, 1.4, 1700, [0.4, 0, 0.3, 1]), camera.orbit({ yaw: -32, pitch: 12, duration: 2000, ease: 'inOut' })),
  ...FLIP.map((ms, i) => flip(i, ms)),
  // 0:09–0:12 the last photograph settles into the listing
  at(BACK, set('p3', 'z', 0, { duration: 1500, ease: 'house' }), set('p3', 'tx', 0, { duration: 1500, ease: 'house' }), set('p3', 'ty', 0, { duration: 1500, ease: 'house' }),
    camera.fit('card', { pad: 140, duration: 1900, ease: 'house' }), camera.orbit({ yaw: 0, pitch: 0, duration: 1900, ease: 'house' }),
    set('info', 'ty', 0, { duration: 1500, ease: 'out' }), set('info', 'opacity', 1, { duration: 1200 }), set('heart', 'opacity', 1, { duration: 900 }), set('dots', 'opacity', 1, { duration: 900 })),
  at(10900, set('world', 'opacity', 0, { duration: 700 })),
  at(11300, sign(1000)),
  // sound: evening air, a few crickets, a warm guitar-like line, the room tone of the cabin
  at(0, sound([note('pad', -5, 0.45, { ms: 5000 }), note('pad', 2, 0.35, { ms: 5000 })])),
  ...[0, 1, 2, 3].map((i) => at(1000 + i * 2400, sound(note('swell', 0, 0.22, { ms: 2600, pan: i % 2 ? 0.5 : -0.5 })))),
  ...[0, 4, 7, 11, 12, 11, 7, 4].map((n, i) => at(4700 + i * 420, sound(note('pluck', n - 5, 0.4, { wet: 0.45, pan: -0.2 })))),
  at(4700, sound([note('pad', -3, 0.5, { ms: 4500 }), note('pad', 4, 0.4, { ms: 4500 }), note('sub', -3, 0.35, { ms: 3000 })])),
  at(9000, sound([note('pad', -5, 0.4, { ms: 3200 }), note('keys', 7, 0.25, { wet: 0.5 })])),
  at(10400, sound(note('tap', 0, 0.4))),
)

export default production({ size: [W, H], fps: 30, background: C.page, fonts: INTER, stage, script: picture, tail: 1300 })
