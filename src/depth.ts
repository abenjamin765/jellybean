// Depth (WebGL) frames from the same compiled scene state: evaluate(c, t) → a base plane (everything flat), one
// textured plane per layer (nodes with `z` or a z track), a screen-space HUD, and a perspective camera that at
// zero orbit frames exactly what the SVG camera frames. Each plane is an SVG pass (renderSVG depth mode), so text
// and paint are rasterized by the same resvg as every other output. Pure: no DOM, no GL.
import { evaluate } from './timeline'
import { boxAt, renderSVG } from './render-svg'
import { index } from './layout'
import type { Compiled, Resolved } from './model'

export const FOV = 30 // vertical, degrees
const MARGIN = 80 // around a layer's box: shadows, scale-ins
const MAX_TEX = 4096

export interface DepthCamera { cx: number; cy: number; zoom: number; yaw: number; pitch: number }
export interface Plane { key: string; svg: string; rect: [number, number, number, number]; z: number }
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
  const target: [number, number, number] = [cam.cx, -cam.cy, 0]
  const pos: [number, number, number] = [target[0] + D * Math.sin(y) * Math.cos(p), target[1] + D * Math.sin(p), D * Math.cos(y) * Math.cos(p)]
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

/** The point of the z = 0 plane (world x, y down) under a screen pixel. */
export function unproject(cam: DepthCamera, size: [number, number], sx: number, sy: number): [number, number] {
  const { pos, f, r, u, k0 } = basis(cam, size)
  const d = f.map((fv, i) => fv + (r[i] * (sx - size[0] / 2) - u[i] * (sy - size[1] / 2)) / k0)
  const t = -pos[2] / d[2]
  return [pos[0] + d[0] * t, -(pos[1] + d[1] * t)]
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36) + s.length.toString(36) }

export function depthFrame(c: Compiled, t: number, o: { href?: (src: string) => string; supersample?: number } = {}): DepthFrame {
  const f = evaluate(c, t), v = f.values, [W, H] = c.size
  const num = (k: string, d: number) => (typeof v[k] === 'number' ? (v[k] as number) : d)
  const camera: DepthCamera = { cx: num('camera:cx', W / 2), cy: num('camera:cy', H / 2), zoom: num('camera:zoom', 1), yaw: num('camera:yaw', 0), pitch: num('camera:pitch', 0) }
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
  const pass = (rect: Plane['rect'], z: number, layer?: string) => {
    const svg = renderSVG(c, f, { href: o.href, depth: { layers, view: rect, scale: scaleFor(rect[2], rect[3]), layer } })
    planes.push({ key: hash(svg), svg, rect, z })
  }
  pass(snap(base), 0)
  // a layer's place: its box plus its own and its ancestors' translation
  const offset = (n: Resolved) => { let tx = 0, ty = 0; for (const [id] of nodes) if (id === n.id || n.id.startsWith(`${id}.`)) { tx += num(`${id}:tx`, 0); ty += num(`${id}:ty`, 0) } return [tx, ty] }
  const paint = new Map([...nodes.keys()].map((id, i) => [id, i])) // equal z: scene (paint) order, as in the flat render
  const ls = [...layers].map((id) => nodes.get(id)).filter((n): n is Resolved => !!n).map((n) => {
    const b = boxAt(n, v), [tx, ty] = offset(n)
    const z = num(`${n.id}:z`, n.z ?? 0), m = MARGIN + Math.max(0, z) * 1.2 // room for the layer's shadow
    return { id: n.id, z, rect: [b.x + tx - m, b.y + ty - m, b.w + 2 * m, b.h + 2 * m] as Plane['rect'], m }
  }).sort((a, b) => a.z - b.z || paint.get(a.id)! - paint.get(b.id)!)
  for (const l of ls) pass(l.rect, l.z, l.id)
  // the cursor rides the topmost layer under it, so it stays on what it points at when layers separate
  const cx = num('cursor:x', c.cursor.start[0]), cy = num('cursor:y', c.cursor.start[1])
  const under = [...ls].reverse().find((l) => cx >= l.rect[0] + l.m && cx <= l.rect[0] + l.rect[2] - l.m && cy >= l.rect[1] + l.m && cy <= l.rect[1] + l.rect[3] - l.m)
  const hud = renderSVG(c, f, { href: o.href, depth: { layers, hud: { cursor: project(camera, c.size, [cx, cy, under?.z ?? 0]) } } })
  return { size: c.size, background: c.background, camera, planes: planes.filter((p) => p.svg.includes('<g') || p.z === 0), hud }
}
