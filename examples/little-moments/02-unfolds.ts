// Little Moments 02 — "The world unfolds" (a maps moment). 12 s.
// A search for "coffee"; a pin drops; streets draw themselves out from where it lands; blocks rise; the camera tilts
// and the flat map rises into a paper city, block by block outward from the pin; a blue route winds to a tiny cup. The city and its look are invented.
// Render (depth): pnpm export examples/little-moments/02-unfolds.ts --mp4 --depth --out out/lm02
import { at, camera, cursor, group, parallel, path, production, rect, row, sequence, set, sound, text, type, withSound } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Node } from '../../src/model'
import { W, H, note, sign, signature } from './common'

const C = { paper: '#f3efe6', block: '#e9e3d6', street: '#ffffff', roof: '#f8f5ee', wall: '#d8cfbe', side: '#f0e7d8', park: '#cfe1c4', water: '#bdd8e6',
  route: '#3478f6', pin: '#ef5a3c', ink: '#2b2722', muted: '#8f877b', cup: '#5b3a29' }
const PX = 960, PY = 560 // where the pin lands
const GX = 190, GY = 150 // street spacing
const COLS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], ROWS = [-4, -3, -2, -1, 0, 1, 2, 3, 4]
const X0 = PX - 5 * GX - GX / 2, X1 = PX + 5 * GX + GX / 2, Y0 = PY - 4 * GY - GY / 2, Y1 = PY + 4 * GY + GY / 2
const SW = 16 // street width
let seed = 7
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)

// ---- streets: every street is two halves that grow away from the pin --------------------------------------
// vertical streets at x = PX + (c + ½)·GX, horizontal at y = PY + (r + ½)·GY (the pin sits in a block's middle… no:
// the pin sits on a crossing, so streets run through it)
type Grow = { id: string; d: number; zero: Cue; cue: (t: number) => Cue }
const grows: Grow[] = []
const streets: Node[] = []
const half = (id: string, horiz: boolean, at0: number, from: number, to: number, w = SW, fill = C.street) => {
  const lo = Math.min(from, to), len = Math.abs(to - from)
  streets.push(horiz ? rect({ id, x: lo, y: at0 - w / 2, width: len, height: w, fill }) : rect({ id, x: at0 - w / 2, y: lo, width: w, height: len, fill }))
  const [P, S] = horiz ? ['bx', 'bw'] : ['by', 'bh']
  const neg = to < from // grows toward smaller coordinates: its start moves with its end
  const dist = horiz ? Math.abs(at0 - PY) : Math.abs(at0 - PX)
  grows.push({ id, d: dist, zero: parallel(set(id, S, 0), ...(neg ? [set(id, P, from)] : [])), cue: (t) => at(t, sequence(
    parallel(set(id, S, len, { duration: 900 + len * 0.35, ease: [0.3, 0, 0.2, 1] }), ...(neg ? [set(id, P, lo, { duration: 900 + len * 0.35, ease: [0.3, 0, 0.2, 1] })] : [])))) })
}
for (const c of [...COLS, 6].map((k) => k - 0.5).concat([0])) { // verticals (and the avenue through the pin)
  const x = PX + c * GX, w = c === 0 ? 26 : SW
  half(`v${c * 2}a`, false, x, PY, Y0, w); half(`v${c * 2}b`, false, x, PY, Y1, w)
}
for (const r of [...ROWS, 5].map((k) => k - 0.5).concat([0])) {
  const y = PY + r * GY, w = r === 0 ? 26 : SW
  half(`h${r * 2}a`, true, y, PX, X0, w); half(`h${r * 2}b`, true, y, PX, X1, w)
}

// ---- blocks: the quarters between streets fill with buildings, parks and a river ------------------------
// each block is split by the avenue through the pin into two lots
type Lot = { x: number; y: number; w: number; h: number; d: number; kind: 'build' | 'park' | 'water' }
const lots: Lot[] = []
for (const c of COLS) for (const r of ROWS) {
  const bx = PX + (c - 0.5) * GX, by = PY + (r - 0.5) * GY
  const parts = c === 0 && r === 0 ? [] : c === 0 ? [[bx, GX / 2], [PX, GX / 2]] : [[bx, GX]]
  for (const [x, w] of parts) for (const [y, h] of (r === 0 ? [[by, GY / 2], [PY, GY / 2]] : [[by, GY]])) {
    const ins = SW / 2 + 6
    const kind = r === 3 ? 'water' : (c === -3 && r === -1) || (c === 2 && r === 1) || (c === -1 && r === 2) ? 'park' : 'build'
    lots.push({ x: x + ins, y: y + ins, w: w - 2 * ins, h: h - 2 * ins, d: Math.hypot(x + w / 2 - PX, y + h / 2 - PY), kind })
  }
}
// buildings: 1–2 per lot, each a solid of one of three heights; they lie flat (z 0) until the tilt
const HEIGHTS = [26, 48, 74]
// …except along the near side of the route, where they stay low so the blue line is never hidden
const FRONT = [[PY - 0.5 * GY, PX, PX + 1.5 * GX], [PY - 1.5 * GY, PX + 1.5 * GX, PX + 2.5 * GX]]
const front = (L: Lot) => FRONT.some(([y, x0, x1]) => L.y > y && L.y < y + 30 && L.x + L.w > x0 && L.x < x1)
const blocks: { node: Node; d: number; h: number }[] = []
const ground: Node[] = []
const pops: { id: string; d: number }[] = []
lots.forEach((L, i) => {
  if (L.kind !== 'build') {
    ground.push(rect({ id: `lot${i}`, x: L.x, y: L.y, width: L.w, height: L.h, radius: 6, fill: L.kind === 'park' ? C.park : C.water }))
    pops.push({ id: `lot${i}`, d: L.d }); return
  }
  ground.push(rect({ id: `lot${i}`, x: L.x, y: L.y, width: L.w, height: L.h, radius: 6, fill: C.block })); pops.push({ id: `lot${i}`, d: L.d })
  const n = L.w > 120 ? 2 : 1
  for (let k = 0; k < n; k++) {
    const w = L.w / n - 8, x = L.x + 4 + k * (L.w / n), hh = L.h * (0.55 + 0.4 * rnd()), y = L.y + 4 + rnd() * (L.h - hh - 8)
    const tall = HEIGHTS[Math.floor(rnd() * 3)], h = front(L) ? 12 : tall
    blocks.push({ d: L.d, h, node: rect({ id: `b${i}_${k}`, x, y, width: w, height: hh - 8, radius: 4, fill: C.roof, stroke: C.wall, strokeWidth: 1.5, z: 0, extrude: h, side: C.side }) })
  }
})
// the destination: a small café marker on a lot up and to the right
const DEST = { x: PX + 2.5 * GX, y: PY - 1.5 * GY } // a crossing
const cup = group({ id: 'cup', x: DEST.x - 34, y: DEST.y - 34, width: 68, height: 68, z: 0 },
  rect({ id: 'disc', x: 0, y: 0, width: 68, height: 68, radius: 34, fill: C.cup, shadow: { y: 8, blur: 18, color: '#3a2418', opacity: 0.3 } }),
  rect({ x: 19, y: 26, width: 24, height: 22, radius: 5, fill: C.paper }),
  path({ x: 41, y: 30, width: 12, height: 14, d: 'M1 2C9 2 9 12 1 12', stroke: C.paper, strokeWidth: 3.5 }),
  path({ x: 22, y: 10, width: 20, height: 14, d: 'M4 13C1 9 7 6 4 2M12 13C9 9 15 6 12 2', stroke: C.paper, strokeWidth: 2.5, opacity: 0.8 }))

// the route: one path along the streets, corners rounded, drawn on from the pin
const RW = 12, RR = 28
const routePts: [number, number][] = [[PX, PY], [PX, PY - 0.5 * GY], [PX + 1.5 * GX, PY - 0.5 * GY], [PX + 1.5 * GX, PY - 1.5 * GY], [DEST.x, DEST.y]]
const routeD = routePts.map(([x, y], k) => {
  if (k === 0) return `M${x} ${y}`
  if (k === routePts.length - 1) return `L${x} ${y}`
  const [px, py] = routePts[k - 1], [nx, ny] = routePts[k + 1], u = (a: number, b: number) => Math.sign(b - a)
  return `L${x - u(px, x) * RR} ${y - u(py, y) * RR}Q${x} ${y} ${x + u(x, nx) * RR} ${y + u(y, ny) * RR}`
}).join('')
const route = path({ id: 'routeLine', x: 0, y: 0, width: W, height: H, d: routeD, stroke: C.route, strokeWidth: RW, trim: 0 })

// the pin: a teardrop with a white eye, its point on (PX, PY)
const pin = group({ id: 'pin', x: PX - 28, y: PY - 76, width: 56, height: 76, z: 0 },
  path({ id: 'drop', x: 0, y: 0, width: 56, height: 76, d: 'M28 76C28 76 2 46 2 28A26 26 0 0 1 54 28C54 46 28 76 28 76Z', fill: C.pin, stroke: '#ffffff', strokeWidth: 3 }),
  rect({ x: 18, y: 18, width: 20, height: 20, radius: 10, fill: '#ffffff' }))
const shadowDot = rect({ id: 'pinShadow', x: PX - 14, y: PY - 5, width: 28, height: 10, radius: 5, fill: '#000000', opacity: 0 })

// ---- the search field (screen space) --------------------------------------------------------------------
const MAG = 'M8 14.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z M12.8 12.8 17 17'
const search = row({ id: 'search', screen: true, kind: 'rect', x: W / 2 - 300, y: H / 2 - 38, width: 600, height: 76, radius: 38, pad: [0, 30, 0, 30], gap: 18, align: 'center',
  fill: '#ffffff', shadow: { y: 12, blur: 40, color: '#4a3f30', opacity: 0.14 } },
  path({ x: 0, y: 0, width: 20, height: 20, d: MAG, stroke: C.muted, strokeWidth: 2.2 }),
  group({ id: 'field', width: 'fill', height: 40 },
    text({ id: 'placeholder', x: 0, y: 4, text: 'Search here', font: { size: 27, weight: 400 }, fill: '#b5ad9f' }),
    text({ id: 'q', x: 0, y: 4, text: 'coffee', font: { size: 27, weight: 500 }, fill: C.ink }),
    rect({ id: 'caret', x: 0, y: 6, width: 2.5, height: 30, fill: C.route })))

const city = group({ id: 'city' },
  rect({ id: 'ground', x: X0 - 400, y: Y0 - 400, width: X1 - X0 + 800, height: Y1 - Y0 + 800, fill: C.paper }),
  group({ id: 'lots' }, ...ground),
  group({ id: 'streets' }, ...streets),
  group({ id: 'route' }, route),
  group({ id: 'blocks' }, ...blocks.map((q) => q.node)),
  shadowDot, cup, pin)

// the closing fade is a paper veil over everything (an opacity on the zoomed city with the cup's shadow inside crashes resvg)
const veil = rect({ id: 'veil', screen: true, x: 0, y: 0, width: W, height: H, fill: C.paper, opacity: 0 })
const stage = group({ id: 'stage' }, city, search, veil, signature(C.ink))

// ---- the score: a small celesta-like line over a soft pad, plus the actions' own sounds --------------------
const picture = parallel(
  cursor.hide({ duration: 0 }),
  set('city', 'opacity', 0), set('q', 'chars', 0), set('pin', 'opacity', 0), set('cup', 'opacity', 0), set('cup', 'scale', 0.4),
  ...pops.map((p) => set(p.id, 'opacity', 0)),
  ...blocks.map((q) => set(q.node.id!, 'opacity', 0)),
  // 0:00–0:02 the field; someone types "coffee"
  at(250, set('search', 'opacity', 0), set('search', 'ty', 10)),
  at(260, set('search', 'opacity', 1, { duration: 500, ease: 'out' }), set('search', 'ty', 0, { duration: 600, ease: 'out' })),
  at(820, withSound(type('q', 'coffee', { interval: 105 }), note('tick', 0, 0.8))),
  // 0:02–0:05 enter: the field rises out of the way; the pin drops; the streets draw out from it
  at(1700, sound(note('tap', 2, 0.7))),
  at(1750, set('search', 'ty', -H / 2 + 92, { duration: 700, ease: [0.5, 0, 0.1, 1] }), set('search', 'scale', 0.8, { duration: 700, ease: [0.5, 0, 0.1, 1] }), set('city', 'opacity', 1, { duration: 300 })),
  at(1950, set('pin', 'ty', -380), set('pin', 'opacity', 1, { duration: 120 }), set('pin', 'ty', 0, { duration: 420, ease: 'in' }), set('pinShadow', 'opacity', 0.18, { duration: 420, ease: 'in' })),
  at(2370, withSound(set('pin', 'scale', 0.86, { duration: 70, ease: 'out' }), ['thock', note('pop', -5, 0.5)])),
  at(2440, set('pin', 'scale', 1, { duration: 380, ease: 'settle' })),
  ...grows.map((g) => g.zero), ...grows.map((g) => g.cue(2400 + g.d * 1.2)),
  ...pops.map((p) => at(2700 + p.d * 1.5, set(p.id, 'opacity', 1, { duration: 450, ease: 'out' }))),
  ...blocks.map((q) => at(3000 + q.d * 1.6, set(q.node.id!, 'opacity', 1, { duration: 500, ease: 'out' }))),
  at(2400, sound([note('swell', 0, 0.5, { ms: 1400 })])),
  ...[0, 4, 7, 11, 14, 16].map((n, k) => at(2450 + k * 260, sound(note('keys', n + 12, 0.32 - k * 0.03, { wet: 0.55, pan: (k % 2 ? 0.3 : -0.3) })))),
  at(2400, sound([note('pad', 0, 0.8, { ms: 5200 }), note('pad', 4, 0.6, { ms: 5200 }), note('pad', 7, 0.5, { ms: 5200 })])),
  // the field leaves; the camera draws back over the whole neighbourhood
  at(3600, set('search', 'opacity', 0, { duration: 600 })),
  at(2600, camera.fit('streets', { pad: -260, duration: 2600 })),
  // 0:05–0:09 the tilt: the map stands up into a city, and the route winds toward the cup
  at(5000, parallel(camera.orbit({ pitch: -38, yaw: 16, duration: 2400, ease: 'house' }),
    ...blocks.map((q) => at(q.d * 0.7, set(q.node.id!, 'z', q.h, { duration: 1300, ease: 'house' }))),
    set('pin', 'z', 12, { duration: 1800, ease: 'house' }), set('cup', 'z', 30, { duration: 1800, ease: 'house' }))),
  at(5000, sound([note('pad', 5, 0.7, { ms: 4800 }), note('pad', 9, 0.55, { ms: 4800 }), note('pad', 12, 0.45, { ms: 4800 }), note('sub', 5, 0.6, { ms: 2600 })])),
  at(5600, set('cup', 'opacity', 1, { duration: 300 }), withSound(set('cup', 'scale', 1, { duration: 500, ease: 'settle' }), note('pop', 3, 0.6))),
  at(6000, set('routeLine', 'trim', 1, { duration: 1700, ease: [0.4, 0, 0.3, 1] })),
  ...[0, 420, 900, 1300].map((ms, k) => at(6000 + ms, sound(note('keys', [7, 9, 12, 14][k] + 12, 0.28, { wet: 0.5 })))),
  // 0:09–0:12 arrival: the camera comes down to the cup; a gentle chime
  at(7900, camera.fit('cup', { raised: true, pad: 120, maxZoom: 2.6, duration: 1700, ease: 'house' })),
  at(7900, camera.orbit({ pitch: -26, yaw: 7, duration: 1700, ease: 'house' })),
  at(8050, sound([note('bell', 0, 0.45, { wet: 0.6 })])), at(8380, sound(note('bell', 7, 0.35, { wet: 0.6 }))),
  at(8050, set('cup', 'scale', 1.15, { duration: 160, ease: 'out' })), at(8210, set('cup', 'scale', 1, { duration: 420, ease: 'settle' })),
  at(10000, set('veil', 'opacity', 1, { duration: 900, ease: 'inOut' })),
  at(10600, sign(1000)),
)

export default production({ size: [W, H], fps: 30, background: C.paper, fonts: INTER, stage, script: picture, tail: 1300 })
