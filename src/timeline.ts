// Pure, random-access timeline evaluation. No DOM, no clocks, no state between calls:
// evaluate(c, t) depends only on (c, t), so seeking and sequential playback cannot diverge.
import type { Compiled, Ease, Frame, Resolved, Segment, Track, Value } from './model'

const CURVES: Record<string, [number, number, number, number]> = {
  in: [0.4, 0, 1, 1],
  out: [0, 0, 0.2, 1],
  inOut: [0.65, 0, 0.35, 1],
  house: [0.65, 0, 0.1, 1], // a move inside a shot: long soft tail
  settle: [0.05, 0.85, 0.3, 1], // arrives at speed, settles
  trip: [0.78, 0, 0.17, 1], // one long cursor trip
  layout: [0.2, 0, 0, 1], // relayout: leaves at once, lands softly (content never waits on an empty box)
}

/** cubic-bezier(x1,y1,x2,y2)(t) as CSS defines it. */
export function bezier([x1, y1, x2, y2]: [number, number, number, number]) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const x = (u: number) => ((ax * u + bx) * u + cx) * u
  return (t: number) => {
    // bisection: monotone in u, deterministic iteration count
    let lo = 0, hi = 1, u = t
    for (let i = 0; i < 32; i++) {
      u = (lo + hi) / 2
      if (x(u) < t) lo = u
      else hi = u
    }
    return ((ay * u + by) * u + cy) * u
  }
}

const cache = new Map<string, (t: number) => number>()
export function ease(e: Ease, t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  if (e === 'linear') return t
  if (e === 'step') return 0
  const key = typeof e === 'string' ? e : e.join()
  let f = cache.get(key)
  if (!f) cache.set(key, (f = bezier(typeof e === 'string' ? CURVES[e] : e)))
  return f(t)
}

// #rgb, #rrggbb or #rrggbbaa → [r, g, b, a]; alpha only appears in the output when either end has it
const hex = (c: string) => {
  const s = c.length === 4 ? c.replace(/\w/g, (d) => d + d) : c
  return [1, 3, 5, 7].map((i) => (i === 7 && s.length < 9 ? 255 : parseInt(s.slice(i, i + 2), 16)))
}
/** A gradient paint: `linear(180deg, #a, #b 40%, #c)` (CSS angles: 0deg points up, 90deg right) or
 *  `radial(#a, #b)` (from the centre out). Stops without a position are spread evenly. */
export interface Gradient { kind: 'linear' | 'radial'; angle: number; stops: [string, number][] }
export function gradient(s: string): Gradient | undefined {
  const m = /^(linear|radial)\((.*)\)$/.exec(s.trim())
  if (!m) return undefined
  const parts = m[2].split(',').map((x) => x.trim())
  let angle = 180
  if (m[1] === 'linear' && /deg$/.test(parts[0])) angle = parseFloat(parts.shift()!)
  const stops = parts.map((x, i): [string, number] => { const [c, at] = x.split(/\s+/); return [c, at ? parseFloat(at) / 100 : parts.length > 1 ? i / (parts.length - 1) : 0] })
  return { kind: m[1] as Gradient['kind'], angle, stops }
}
const gradientString = (g: Gradient) => `${g.kind}(${g.kind === 'linear' ? `${+g.angle.toFixed(2)}deg, ` : ''}${g.stops.map(([c, at]) => `${c} ${+(at * 100).toFixed(2)}%`).join(', ')})`
export function interpolate(a: Value, b: Value, p: number): Value {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * p
  // gradients of the same kind and stop count tween stop by stop (angle, colours and positions)
  const ga = typeof a === 'string' && a[0] !== '#' ? gradient(a) : undefined, gb = typeof b === 'string' && b[0] !== '#' ? gradient(b) : undefined
  if (ga && gb && ga.kind === gb.kind && ga.stops.length === gb.stops.length)
    return gradientString({ kind: ga.kind, angle: ga.angle + (gb.angle - ga.angle) * p, stops: ga.stops.map(([c, at], i) => [interpolate(c, gb.stops[i][0], p) as string, at + (gb.stops[i][1] - at) * p]) })
  if (typeof a === 'string' && typeof b === 'string' && a[0] === '#' && b[0] === '#') {
    const A = hex(a), B = hex(b), out = A.map((v, i) => Math.round(v + (B[i] - v) * p).toString(16).padStart(2, '0'))
    return '#' + (a.length === 9 || b.length === 9 ? out : out.slice(0, 3)).join('')
  }
  return p < 1 ? a : b // discrete values switch at the end of their segment ('step' ease: at the start)
}

/** Value of one track at t. Segments are sorted and non-overlapping (the compiler guarantees it). */
export function sample(track: Track, t: number): Value {
  const segs = track.segments
  let lo = 0, hi = segs.length - 1, found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (segs[mid].t0 <= t) (found = mid), (lo = mid + 1)
    else hi = mid - 1
  }
  if (found < 0) return track.base
  const s: Segment = segs[found]
  if (t >= s.t1) return s.to
  const from = s.from ?? track.base
  if (s.ease === 'step') return s.to
  const u = (t - s.t0) / (s.t1 - s.t0), v = interpolate(from, s.to, ease(s.ease, u))
  if (s.v0 === undefined || typeof v !== 'number' || typeof from !== 'number') return v
  // a hand-off leaves at the speed of the move it took over: add a Hermite tangent term that turns the ease's own
  // starting speed into v0 (it vanishes, with its slope, at the end, so the landing is the ease's)
  const D = s.t1 - s.t0, e0 = ease(s.ease, 1e-3) / 1e-3
  return v + (s.v0 * D - e0 * ((s.to as number) - from)) * u * (1 - u) ** 2
}

export function evaluate(c: Compiled, t: number): Frame {
  const time = Math.max(0, Math.min(c.duration, t))
  const values: Record<string, Value> = {}
  for (const key in c.tracks) values[key] = sample(c.tracks[key], time)
  camera(c, time, values)
  for (const h of c.holds ?? []) if (h.t0 <= time && time < h.t1) { const k = h.cursor ?? 'cursor'; [values[`${k}:x`], values[`${k}:y`]] = held(c, h, values) }
  return { t: time, values, active: c.cues.filter((q) => q.t0 <= time && time < q.t1) }
}

// A node's centre in world space: its box plus its own and its ancestors' translation (ids are dotted paths).
const ancestry = (id: string) => id.split('.').map((_, i, p) => p.slice(0, i + 1).join('.'))
const anchorKeys = (id: string) => [`${id}:bx`, `${id}:by`, `${id}:bw`, `${id}:bh`, ...ancestry(id).flatMap((a) => [`${a}:tx`, `${a}:ty`])]
const index = new WeakMap<Compiled, Map<string, Resolved>>()
function anchor(c: Compiled, id: string, v: Record<string, Value>): [number, number] {
  let m = index.get(c)
  if (!m) { m = new Map(); const walk = (n: Resolved) => { m!.set(n.id, n); n.children.forEach(walk) }; walk(c.scene); index.set(c, m) }
  const n = m.get(id)!, g = (k: string, d: number) => (typeof v[`${id}:${k}`] === 'number' ? v[`${id}:${k}`] as number : d)
  let x = g('bx', n.box.x) + g('bw', n.box.w) / 2, y = g('by', n.box.y) + g('bh', n.box.h) / 2
  for (const a of ancestry(id)) { x += typeof v[`${a}:tx`] === 'number' ? v[`${a}:tx`] as number : 0; y += typeof v[`${a}:ty`] === 'number' ? v[`${a}:ty`] as number : 0 }
  return [x, y]
}

/** Where a held cursor is (cursor.hold): its offset from the node at the start of the hold, kept. `values` defaults to t1's. */
export function held(c: Pick<Compiled, 'tracks' | 'scene' | 'cursor'>, h: NonNullable<Compiled['holds']>[number], values?: Record<string, Value>): [number, number] {
  const k = h.cursor ?? 'cursor', start = (h.cursor && c.cursor.named?.[h.cursor.slice(7)]?.start) || c.cursor.start
  const at = (t: number) => { const o: Record<string, Value> = {}; for (const key of [`${k}:x`, `${k}:y`, ...anchorKeys(h.id)]) if (c.tracks[key]) o[key] = sample(c.tracks[key], t); return o }
  const v0 = at(h.t0), [x0, y0] = anchor(c as Compiled, h.id, v0), [x1, y1] = anchor(c as Compiled, h.id, values ?? at(h.t1))
  return [(v0[`${k}:x`] as number ?? start[0]) + x1 - x0, (v0[`${k}:y`] as number ?? start[1]) + y1 - y0]
}

/** The segment of a track running at t, if any. */
function running(track: Track | undefined, t: number): Segment | undefined {
  const s = track?.segments.filter((x) => x.t0 <= t).pop()
  return s && t < s.t1 && s.ease !== 'step' ? s : undefined
}
/** A camera zoom changes geometrically (each moment scales by the same factor, so a long pull doesn't rush its start
 *  and crawl at its end), and a pan moving with it travels in step with the scale: the share of the way the centre has
 *  gone is the share of the way 1/zoom has gone, so the frame's edges slide steadily instead of the centre racing ahead. */
function camera(c: Compiled, t: number, values: Record<string, Value>) {
  const zs = running(c.tracks['camera:zoom'], t)
  if (!zs) return
  // a hand-off (a move that took over a running one) keeps its speed instead: the raw tracks, with their v0, are drawn
  if (['zoom', 'cx', 'cy'].some((k) => running(c.tracks[`camera:${k}`], t)?.v0 !== undefined)) return
  const z0 = (zs.from ?? c.tracks['camera:zoom'].base) as number, z1 = zs.to as number
  if (!(z0 > 0 && z1 > 0) || Math.abs(z1 / z0 - 1) < 0.01) return
  const p = ease(zs.ease, (t - zs.t0) / (zs.t1 - zs.t0)), z = z0 * (z1 / z0) ** p
  values['camera:zoom'] = z
  const w = (1 / z - 1 / z0) / (1 / z1 - 1 / z0)
  for (const k of ['cx', 'cy']) {
    const s = running(c.tracks[`camera:${k}`], t)
    if (s && s.t0 === zs.t0 && s.t1 === zs.t1) { const a = (s.from ?? c.tracks[`camera:${k}`].base) as number; values[`camera:${k}`] = a + ((s.to as number) - a) * w }
  }
}
