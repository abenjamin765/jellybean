// Depth (WebGL) frames from the same compiled scene state: evaluate(c, t) → a base plane (everything flat), one
// textured plane per layer (nodes with `z` or a z track), a screen-space HUD, and a perspective camera that at
// zero orbit frames exactly what the SVG camera frames. Each plane is an SVG pass (renderSVG depth mode), so text
// and paint are rasterized by the same resvg as every other output. Pure: no DOM, no GL.
import { evaluate, gradient, interpolate } from './timeline'
import { boxAt, namedPos, renderSVG } from './render-svg'
import { flatten, type Pt } from './pathlen'
import { index } from './layout'
import type { Compiled, Resolved, Value } from './model'

export const FOV = 30 // vertical, degrees
const MARGIN = 80 // around a layer's box: shadows, scale-ins
const MAX_TEX = 4096

export interface DepthCamera { cx: number; cy: number; zoom: number; yaw: number; pitch: number; /** The height the camera looks at (default the page, 0). */ aim?: number }
/** An extruded layer's walls: triangles in world space (x, y down, z), a colour per vertex, and their opacity. */
export interface Walls { pos: number[]; rgb: number[]; opacity: number }
export interface Plane { key: string; svg: string; rect: [number, number, number, number]; z: number; blend?: Resolved['blend']; walls?: Walls }
export interface DepthFrame { size: [number, number]; background: string; camera: DepthCamera; planes: Plane[]; hud: string }

/** Nodes that are layers: an authored `z`, or a z track. */
export function layerIds(c: Compiled): Set<string> {
  const ids = new Set(Object.keys(c.tracks).filter((k) => k.endsWith(':z')).map((k) => k.slice(0, -2)))
  for (const n of index(c.scene).values()) if (n.z !== undefined) ids.add(n.id)
  return ids
}

/** Camera position (GL coordinates: x right, y up, z toward the viewer) and the distance that matches the SVG zoom. */
export function cameraPose(cam: DepthCamera, size: [number, number]) {
  const D = size[1] / 2 / Math.tan((FOV * Math.PI) / 360) / cam.zoom
  const y = (cam.yaw * Math.PI) / 180, p = (cam.pitch * Math.PI) / 180
  const target: [number, number, number] = [cam.cx, -cam.cy, cam.aim ?? 0]
  const pos: [number, number, number] = [target[0] + D * Math.sin(y) * Math.cos(p), target[1] + D * Math.sin(p), target[2] + D * Math.cos(y) * Math.cos(p)]
  return { pos, target, D }
}

const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i])
const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0)
const norm = (a: number[]) => { const l = Math.hypot(...a); return a.map((v) => v / l) }
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const basis = (cam: DepthCamera, size: [number, number]) => {
  const { pos, target } = cameraPose(cam, size)
  const f = norm(sub(target, pos)), r = norm(cross(f, [0, 1, 0]))
  return { pos, f, r, u: cross(r, f), k0: size[1] / 2 / Math.tan((FOV * Math.PI) / 360) }
}

/** Where a world point (x, y down, z toward the viewer) lands on screen. Same math as the GL camera. */
export function project(cam: DepthCamera, size: [number, number], [x, y, z]: [number, number, number]): [number, number] {
  const { pos, f, r, u, k0 } = basis(cam, size)
  const v = sub([x, -y, z], pos), k = k0 / dot(v, f)
  return [size[0] / 2 + dot(v, r) * k, size[1] / 2 - dot(v, u) * k]
}

/** Whether a layer (its rect, from height z down to the page) lies wholly beyond one edge of the picture: it needn't be drawn. */
export function outside(cam: DepthCamera, size: [number, number], [x, y, w, h]: Plane['rect'], z: number): boolean {
  const { pos, f } = basis(cam, size)
  const ps = [x, x + w].flatMap((px) => [y, y + h].flatMap((py) => [0, z].map((pz): [number, number, number] => [px, py, pz])))
  if (ps.some(([px, py, pz]) => dot(sub([px, -py, pz], pos), f) <= 1)) return false // reaches behind the camera
  const on = ps.map((p) => project(cam, size, p))
  return on.every(([sx]) => sx < 0) || on.every(([sx]) => sx > size[0]) || on.every(([, sy]) => sy < 0) || on.every(([, sy]) => sy > size[1])
}

/** The point of the z = 0 plane (world x, y down) under a screen pixel. */
export function unproject(cam: DepthCamera, size: [number, number], sx: number, sy: number): [number, number] {
  const { pos, f, r, u, k0 } = basis(cam, size)
  const d = f.map((fv, i) => fv + (r[i] * (sx - size[0] / 2) - u[i] * (sy - size[1] / 2)) / k0)
  const t = -pos[2] / d[2]
  return [pos[0] + d[0] * t, -(pos[1] + d[1] * t)]
}

export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36) + s.length.toString(36) }

/** A rounded box's outline, clockwise from its top-left corner. */
function boxOutline(x: number, y: number, w: number, h: number, r: number): Pt[] {
  const k = Math.max(0, Math.min(r, w / 2, h / 2))
  if (k < 0.01) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
  const N = 10, corners: [number, number, number][] = [[x + k, y + k, 180], [x + w - k, y + k, 270], [x + w - k, y + h - k, 0], [x + k, y + h - k, 90]]
  return corners.flatMap(([cx, cy, a0]) => Array.from({ length: N + 1 }, (_, i): Pt => { const a = ((a0 + (90 * i) / N) * Math.PI) / 180; return [cx + k * Math.cos(a), cy + k * Math.sin(a)] }))
}
const area = (ps: Pt[]) => ps.reduce((s, [x, y], i) => { const [qx, qy] = ps[(i + 1) % ps.length]; return s + x * qy - qx * y }, 0) / 2
const LIGHT = [-0.5, -0.866] // from the upper left, like the flat shadows (y down)

/** The walls of an extruded node: its outline as drawn at this frame, from its face (z) down to `bottom`. `chain`: the node's ancestors, then itself. */
function wallsOf(chain: Resolved[], v: Record<string, Value>, z: number, bottom: number): Walls {
  const n = chain[chain.length - 1], num = (id: string, k: string, d: number) => (typeof v[`${id}:${k}`] === 'number' ? v[`${id}:${k}`] as number : d)
  const b = boxAt(n, v)
  let subs = n.type === 'path' && n.d ? flatten(n.d).subs.map((s) => s.map(([x, y]): Pt => [x + b.x, y + b.y])) : [boxOutline(b.x, b.y, b.w, b.h, num(n.id, 'radius', n.radius ?? 0))]
  let opacity = 1
  for (let i = chain.length - 1; i >= 0; i--) { // the same transforms the SVG applies: own (about the box centre), then the parent's content transform
    const m = chain[i], bx = boxAt(m, v), cx = bx.x + bx.w / 2, cy = bx.y + bx.h / 2, s = num(m.id, 'scale', 1), a = (num(m.id, 'rotate', m.rotate ?? 0) * Math.PI) / 180
    const tx = num(m.id, 'tx', 0), ty = num(m.id, 'ty', 0), co = Math.cos(a) * s, si = Math.sin(a) * s, p = chain[i - 1]
    const [cs, ctx, cty] = p ? [num(p.id, 'cs', 1), num(p.id, 'ctx', 0), num(p.id, 'cty', 0)] : [1, 0, 0]
    subs = subs.map((ps) => ps.map(([x, y]): Pt => [(cx + tx + co * (x - cx) - si * (y - cy)) * cs + ctx, (cy + ty + si * (x - cx) + co * (y - cy)) * cs + cty]))
    opacity *= num(m.id, 'opacity', m.opacity ?? 1) * num(m.id, 'vis', m.hidden ? 0 : 1)
  }
  const fill = String(v[`${n.id}:fill`] ?? n.fill ?? 'none'), base = fill[0] === '#' ? fill : gradient(fill)?.stops[0][0] ?? '#8a8a92'
  const side = n.side ?? (interpolate(base, '#000000', 0.14) as string), hex = side.length < 6 ? side.replace(/\w/g, '$&$&') : side
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  // which way is out follows from the winding of the largest subpath; holes wind the other way, so theirs comes out right too
  const turn = Math.sign(subs.reduce((m, s) => (Math.abs(area(s)) > Math.abs(m) ? area(s) : m), 0)) || 1
  const out: Walls = { pos: [], rgb: [], opacity }
  for (const ps of subs) for (let i = 0; i < ps.length; i++) {
    const [p, q] = turn > 0 ? [ps[i], ps[(i + 1) % ps.length]] : [ps[(i + 1) % ps.length], ps[i]], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy)
    if (l < 1e-6) continue
    const shade = 0.88 + 0.12 * ((dy / l) * LIGHT[0] - (dx / l) * LIGHT[1]) // outward normal: (dy, −dx)
    for (const [r, h] of [[p, z], [q, bottom], [p, bottom], [p, z], [q, z], [q, bottom]] as [Pt, number][]) { out.pos.push(r[0], r[1], h); out.rgb.push(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade) }
  }
  return out
}

export function depthFrame(c: Compiled, t: number, o: { href?: (src: string) => string; supersample?: number } = {}): DepthFrame {
  const f = evaluate(c, t), v = f.values, [W, H] = c.size
  const num = (k: string, d: number) => (typeof v[k] === 'number' ? (v[k] as number) : d)
  const camera: DepthCamera = { cx: num('camera:cx', W / 2), cy: num('camera:cy', H / 2), zoom: num('camera:zoom', 1), yaw: num('camera:yaw', 0), pitch: num('camera:pitch', 0), ...(v['camera:z'] && { aim: num('camera:z', 0) }) }
  const layers = layerIds(c), nodes = index(c.scene)
  const ss = o.supersample ?? 1
  // textures survive camera moves: scale in half-octave steps, base rect snapped to a coarse world grid
  const q = 2 ** (Math.ceil(Math.log2(camera.zoom * ss) * 2) / 2)
  const scaleFor = (w: number, h: number) => Math.min(q, MAX_TEX / Math.max(w, h))
  const G = 256 / q, snap = ([x, y, w, h]: Plane['rect']): Plane['rect'] => { const x0 = Math.floor(x / G) * G, y0 = Math.floor(y / G) * G; return [x0, y0, Math.ceil((x + w) / G) * G - x0, Math.ceil((y + h) / G) * G - y0] }
  // base: exactly the part of the z = 0 plane the camera sees (screen corners cast onto it), plus a little
  const foot = [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => unproject(camera, c.size, x, y))
  const xs = foot.map((p) => p[0]), ys = foot.map((p) => p[1]), pad = 24 / camera.zoom
  const base: [number, number, number, number] = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad]
  const planes: Plane[] = []
  const pass = (rect: Plane['rect'], z: number, layer?: string, part?: 'face' | 'shadow', more: Partial<Plane> = {}) => {
    const svg = renderSVG(c, f, { href: o.href, depth: { layers, view: rect, scale: Math.min(scaleFor(rect[2], rect[3]), part === 'shadow' ? 1 : Infinity), layer, // a solid's shadow is all blur: one texel per px is plenty
      ...(part && { part }) } })
    planes.push({ key: hash(svg), svg, rect, z, ...more })
  }
  pass(snap(base), 0)
  // a layer's place: its box plus its own and its ancestors' translation
  const offset = (n: Resolved) => { let tx = 0, ty = 0; for (const [id] of nodes) if (id === n.id || n.id.startsWith(`${id}.`)) { tx += num(`${id}:tx`, 0); ty += num(`${id}:ty`, 0) } return [tx, ty] }
  const paint = new Map([...nodes.keys()].map((id, i) => [id, i])) // equal z: scene (paint) order, as in the flat render
  const ls = [...layers].map((id) => nodes.get(id)).filter((n): n is Resolved => !!n).map((n) => {
    const b = boxAt(n, v), [tx, ty] = offset(n)
    const z = num(`${n.id}:z`, n.z ?? 0), m = MARGIN + Math.max(0, z) * 1.2 // room for the layer's shadow
    return { id: n.id, z, rect: [b.x + tx - m, b.y + ty - m, b.w + 2 * m, b.h + 2 * m] as Plane['rect'], m }
  }).filter((l) => !outside(camera, c.size, l.rect, l.z)).sort((a, b) => a.z - b.z || paint.get(a.id)! - paint.get(b.id)!)
  const up = new Map([...nodes.values()].flatMap((p) => p.children.map((ch) => [ch.id, p] as const)))
  for (const l of ls) {
    const n = nodes.get(l.id)!, blend = n.blend && { blend: n.blend }
    if (!n.extrude || l.z <= 0.5) { pass(l.rect, l.z, l.id, undefined, blend); continue }
    // a solid: one shadow on the plane it stands on (or hovers over), then the walls and the face
    const bottom = Math.max(0, l.z - n.extrude), chain = [n]
    for (let p = up.get(n.id); p; p = up.get(p.id)) chain.unshift(p)
    pass(l.rect, bottom, l.id, 'shadow')
    const d = l.m - MARGIN // no shadow on the face, so no room for one: its texture is the same at any height
    pass([l.rect[0] + d, l.rect[1] + d, l.rect[2] - 2 * d, l.rect[3] - 2 * d], l.z, l.id, 'face', { ...blend, walls: wallsOf(chain, v, l.z, bottom) })
  }
  // the cursor rides the topmost layer under it, so it stays on what it points at when layers separate
  const onto = (cx: number, cy: number): [number, number] => {
    const under = [...ls].reverse().find((l) => cx >= l.rect[0] + l.m && cx <= l.rect[0] + l.rect[2] - l.m && cy >= l.rect[1] + l.m && cy <= l.rect[1] + l.rect[3] - l.m)
    return project(camera, c.size, [cx, cy, under?.z ?? 0])
  }
  const hud = renderSVG(c, f, { href: o.href, depth: { layers, hud: { cursor: onto(num('cursor:x', c.cursor.start[0]), num('cursor:y', c.cursor.start[1])),
    ...(c.cursor.named && { named: Object.fromEntries(Object.keys(c.cursor.named).map((k) => [k, onto(...namedPos(c, v, k))])) }) } } })
  return { size: c.size, background: c.background, camera, planes: planes.filter((p) => p.svg.includes('<g') || p.z === 0), hud }
}
