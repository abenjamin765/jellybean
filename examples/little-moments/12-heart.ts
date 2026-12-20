// Little Moments 12 — "The little heart" (a photo-sharing moment). 12.5 s, WebGL depth.
// A photograph in a feed. A double tap. A white heart lifts out of the picture and turns out to be an object, with
// thickness, catching the light as the camera moves around it. Then the camera follows it home: it shrinks, turns red
// and settles into the little heart under the photo. The post, the account and the picture are invented.
// Render: pnpm export examples/little-moments/12-heart.ts --mp4 --depth --out out/lm12
import { group, parallel, path, production, rect, row, column, sequence, set, sound, text, camera } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Node } from '../../src/model'
import { W, H, at, note, sign, signature } from './common'

const C = { page: '#fafafa', card: '#ffffff', ink: '#1c1c1f', muted: '#8a8a92', line: '#ececf0', red: '#f0405b', redSide: '#b8233d' }
const HEART24 = 'M12 21s-7.5-4.6-9.6-9.2C.8 8.2 2.9 4 6.9 4c2.2 0 3.7 1.2 5.1 3 1.4-1.8 2.9-3 5.1-3 4 0 6.1 4.2 4.5 7.8C19.5 16.4 12 21 12 21Z'
const scaleD = (d: string, k: number) => d.replace(/-?\d*\.?\d+/g, (n) => String(+(+n * k).toFixed(2)))

// ---- the post --------------------------------------------------------------------------------------------------
const CX = 960, CW = 600, CY0 = 110
const PX = CX - CW / 2, PY = CY0 + 72, PS = 600 // the photo
const photo = rect({ id: 'photo', x: PX, y: PY, width: PS, height: PS, fill: 'linear(180deg, #8fc6ff, #dcefff)', clip: true },
  rect({ x: 0, y: 330, width: PS, height: 270, fill: 'linear(180deg, #2f6fb3, #24578f)' }),
  rect({ x: 330, y: 360, width: 150, height: 240, radius: 75, fill: 'linear(180deg, #1b3f69, #10294a)' }),
  rect({ x: 0, y: 545, width: PS, height: 55, fill: '#e9d7b8' }),
  rect({ x: 0, y: 545, width: PS, height: 6, fill: '#d2bd98' }),
  path({ x: 150, y: 250, width: 40, height: 330, d: 'M18 0C24 90 14 200 22 330L36 330C28 200 34 90 26 0Z', fill: '#7a5332' }),
  ...[[60, 90, 170], [150, 40, 190], [220, 120, 160], [100, 170, 150], [190, 200, 140]].map(([x, y, d], i) => rect({ x, y, width: d, height: d, radius: d / 2, fill: i % 2 ? '#3f8f4a' : '#58a85c' })),
  ...[[110, 140], [210, 110], [270, 190], [150, 230], [235, 265], [90, 215]].map(([x, y]) => rect({ x, y, width: 26, height: 30, radius: 13, fill: '#ffd23f' })),
  path({ x: 108, y: 505, width: 120, height: 76, d: 'M0 0H120L104 76H16Z', fill: '#c8643b' }),
  rect({ x: 420, y: 70, width: 90, height: 90, radius: 45, fill: '#fff6d6', opacity: 0.9, blur: 6 }))
const icon = (id: string, d: string, o: Partial<Node> = {}) => path({ id, width: 30, height: 30, d, stroke: C.ink, strokeWidth: 2.2, fill: 'none', ...o })
const post = column({ id: 'post', x: PX, y: CY0, width: CW, kind: 'rect', fill: C.card, radius: 18, shadow: { y: 10, blur: 40, color: '#1c1c1f', opacity: 0.08 } },
  row({ id: 'head', width: CW, height: 72, align: 'center', pad: [0, 18, 0, 18], gap: 12 },
    rect({ width: 38, height: 38, radius: 19, fill: 'linear(135deg, #ffd27a, #e8739a)' }),
    column({ gap: 2 }, text({ text: 'marisol.draws', font: { size: 17, weight: 600 }, fill: C.ink }), text({ text: 'Ostuni', font: { size: 14, weight: 400 }, fill: C.muted }))),
  rect({ id: 'photoSlot', width: PS, height: PS, fill: 'none' }),
  row({ id: 'actions', width: CW, height: 64, align: 'center', pad: [0, 18, 0, 18], gap: 18 },
    icon('like', scaleD(HEART24, 1.25), { states: { liked: { '': { fill: C.red, stroke: C.red } } } }),
    icon('comment', 'M15 4C8 4 3 8.5 3 14c0 2.6 1.1 5 3 6.8L5 26l5.6-2.6c1.4.4 2.9.6 4.4.6 7 0 12-4.5 12-10S22 4 15 4Z'),
    icon('share', 'M4 14L26 4L18 26L14 16Z')),
  text({ id: 'likes', text: '1,204 likes', font: { size: 17, weight: 600 }, fill: C.ink, x: 18 }),
  row({ pad: [6, 18, 22, 18], gap: 8 }, text({ text: 'marisol.draws', font: { size: 16, weight: 600 }, fill: C.ink }), text({ text: 'the courtyard at four', font: { size: 16, weight: 400 }, fill: C.ink })))

// ---- the heart: slices stacked in depth give it thickness --------------------------------------------------------
const HS = 240, HX = CX - HS / 2, HY = PY + PS / 2 - HS / 2, N = 8, GAP = 5
const HEART = scaleD(HEART24, HS / 24)
const slice = (i: number) => path({ id: `h${i}`, x: HX, y: HY, width: HS, height: HS, d: HEART, z: 0, opacity: 0,
  fill: i === N - 1 ? '#ffffff' : `linear(160deg, #ffffff, ${['#d9d2e0', '#ddd6e3', '#e1dbe7', '#e6e0ea', '#eae5ee', '#eeeaf1', '#f3f0f5'][i]})` })
const slices = Array.from({ length: N }, (_, i) => slice(i))
const stage = group({ id: 'stage' }, group({ id: 'world' }, post, photo, ...slices), signature(C.ink))

// like icon centre in the laid-out card (header 72 + photo 600, actions row padded 18 at left, 64 tall)
const LIKE = { x: PX + 18 + 15, y: CY0 + 72 + PS + 32 }
const all = (f: (id: string, i: number) => Cue) => slices.map((_, i) => f(`h${i}`, i))
const HC = { x: CX, y: PY + PS / 2 }
const TAP = 1900, POP = 2150, LIFT = 2700, HOME = 5300, LAND = 7000
const cam = (cx: number, cy: number, zoom: number, ms: number, ease: [number, number, number, number] = [0.4, 0, 0.2, 1]) =>
  parallel(set('camera', 'cx', cx, { duration: ms, ease }), set('camera', 'cy', cy, { duration: ms, ease }), set('camera', 'zoom', zoom, { duration: ms, ease }))

const picture = parallel(
  set('camera', 'cx', HC.x), set('camera', 'cy', HC.y), set('camera', 'zoom', 1.25),
  set('cursor', 'opacity', 0), set('cursor', 'shape', 'touch'),
  set('world', 'opacity', 0), at(0, set('world', 'opacity', 1, { duration: 700, ease: 'out' })),
  // 0:01.9 a double tap
  at(1300, set('cursor', 'opacity', 1, { duration: 200 }), set('cursor', 'x', HC.x + 40, { duration: 500, ease: 'out' }), set('cursor', 'y', HC.y + 60, { duration: 500, ease: 'out' })),
  at(TAP, sequence(set('cursor', 'press', 1, { duration: 70 }), set('cursor', 'press', 0, { duration: 90 }), set('cursor', 'press', 1, { duration: 70 }), set('cursor', 'press', 0, { duration: 120 })),
    sound([note('tap', 2, 0.5), note('tap', 4, 0.5, { delay: 160 })])),
  at(POP + 200, set('cursor', 'opacity', 0, { duration: 300 })),
  // 0:02.1 a white heart pops out of the picture
  ...all((id) => at(POP, set(id, 'opacity', 1, { duration: 80 }), sequence(set(id, 'scale', 0.2), set(id, 'scale', 1.1, { duration: 260, ease: 'out' }), set(id, 'scale', 1, { duration: 380, ease: [0.3, 1.5, 0.5, 1] })))),
  at(POP, sound([note('pop', 7, 0.5), note('bell', 19, 0.25, { wet: 0.5, delay: 60 })])),
  // 0:02.7 …and lifts off it: an object, with thickness, turning in the light
  ...all((id, i) => at(LIFT, set(id, 'z', 150 + i * GAP, { duration: 2300, ease: [0.3, 0, 0.2, 1] }), sequence(set(id, 'rotate', -10, { duration: 1300, ease: 'inOut' }), set(id, 'rotate', 6, { duration: 1300, ease: 'inOut' })))),
  at(LIFT, camera.orbit({ yaw: 30, pitch: -16, duration: 2500, ease: 'inOut' }), cam(HC.x - 80, HC.y - 40, 1.9, 2500, [0.4, 0, 0.3, 1]),
    sound([note('swell', -5, 0.3, { ms: 900 }), note('pad', 5, 0.35, { ms: 3400, delay: 300 }), note('pad', 9, 0.28, { ms: 3400, delay: 300 }), note('pad', 12, 0.22, { ms: 3400, delay: 300 }), note('bell', 24, 0.15, { wet: 0.7, delay: 900 }), note('bell', 28, 0.12, { wet: 0.7, delay: 1500 })])),
  // 0:05.3 the camera follows it home: it shrinks, flattens, turns red and lands in the like button
  ...all((id, i) => at(HOME, set(id, 'tx', LIKE.x - HC.x, { duration: LAND - HOME, ease: [0.5, 0, 0.3, 1] }), set(id, 'ty', LIKE.y - HC.y, { duration: LAND - HOME, ease: [0.5, 0, 0.3, 1] }),
    set(id, 'scale', 30 / HS, { duration: LAND - HOME, ease: [0.5, 0, 0.4, 1] }), set(id, 'z', 0, { duration: LAND - HOME, ease: [0.5, 0, 0.4, 1] }), set(id, 'rotate', 0, { duration: 900 }),
    set(id, 'fill', i === N - 1 ? C.red : `linear(160deg, ${C.red}, ${C.redSide})`, { duration: 900, ease: 'inOut' }))),
  at(HOME, camera.orbit({ yaw: 0, pitch: 0, duration: LAND - HOME, ease: 'inOut' }), cam(LIKE.x + 120, LIKE.y - 60, 1.35, LAND - HOME, [0.5, 0, 0.3, 1]),
    ...[17, 14, 12, 9, 5].map((n, i) => sound(note('pluck', n + 12, 0.22, { delay: i * 220, wet: 0.45 })))),
  // 0:07 it settles into the little red heart
  ...all((id) => at(LAND, set(id, 'opacity', 0, { duration: 120 }))),
  at(LAND, sequence(parallel(set('post.actions.like', 'fill', C.red), set('post.actions.like', 'stroke', C.red), set('post.actions.like', 'scale', 1.4)), set('post.actions.like', 'scale', 1, { duration: 520, ease: [0.3, 1.6, 0.5, 1] })),
    set('post.likes', 'text', '1,205 likes'), sound([note('thock', 2, 0.5), note('pop', 14, 0.35), note('keys', 5, 0.3, { wet: 0.5, delay: 120 }), note('keys', 12, 0.25, { wet: 0.5, delay: 200 })])),
  at(LAND + 500, cam(CX, CY0 + 420, 1.05, 2400, [0.3, 0, 0.15, 1])),
  at(10000, set('world', 'opacity', 0, { duration: 700 })),
  at(10500, sign(1000)),
)

export default production({ size: [W, H], fps: 30, background: C.page, fonts: INTER, stage, script: picture, tail: 1200 })
