// SVG path data as polylines (curves and arcs in 32 steps each): its length, for drawing a stroke on (`trim`; resvg
// ignores `pathLength`, so the renderer turns trim into a dash array in real units), and its outline, for `extrude`.
export type Pt = [number, number]
const cache = new Map<string, { len: number; subs: Pt[][] }>()
export const pathLength = (d: string) => flatten(d).len

export function flatten(d: string): { len: number; subs: Pt[][] } {
  const hit = cache.get(d)
  if (hit !== undefined) return hit
  const subs: Pt[][] = []
  const tok = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) ?? []
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, len = 0, cx = 0, cy = 0 // cx, cy: last control point
  const num = () => Number(tok[i++])
  const put = (nx: number, ny: number) => { if (!subs.length) subs.push([[x, y]]); subs[subs.length - 1].push([nx, ny]) }
  const line = (nx: number, ny: number) => { len += Math.hypot(nx - x, ny - y); x = nx; y = ny; put(x, y) }
  const curve = (f: (t: number) => Pt) => { let px = x, py = y; for (let k = 1; k <= 32; k++) { const [qx, qy] = f(k / 32); len += Math.hypot(qx - px, qy - py); px = qx; py = qy; put(px, py) } x = px; y = py }
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++]
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0
    if (C === 'Z') { line(sx, sy); cx = x; cy = y; continue }
    if (C === 'M') { x = sx = num() + ox; y = sy = num() + oy; subs.push([[x, y]]); cmd = rel ? 'l' : 'L' }
    else if (C === 'L') line(num() + ox, num() + oy)
    else if (C === 'H') line(num() + ox, y)
    else if (C === 'V') line(x, num() + oy)
    else if (C === 'C' || C === 'S') {
      const [x1, y1] = C === 'C' ? [num() + ox, num() + oy] : [2 * x - cx, 2 * y - cy]
      const x2 = num() + ox, y2 = num() + oy, x3 = num() + ox, y3 = num() + oy, x0 = x, y0 = y
      curve((t) => { const u = 1 - t; return [u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3] })
      cx = x2; cy = y2; continue
    } else if (C === 'Q' || C === 'T') {
      const [x1, y1] = C === 'Q' ? [num() + ox, num() + oy] : [2 * x - cx, 2 * y - cy]
      const x2 = num() + ox, y2 = num() + oy, x0 = x, y0 = y
      curve((t) => { const u = 1 - t; return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2] })
      cx = x1; cy = y1; continue
    } else if (C === 'A') { // endpoint → centre form (SVG 1.1, F.6)
      let rx = Math.abs(num()), ry = Math.abs(num()); const phi = (num() * Math.PI) / 180, large = num(), sweep = num(), nx = num() + ox, ny = num() + oy
      if (!rx || !ry || (nx === x && ny === y)) { line(nx, ny); cx = x; cy = y; continue }
      const co = Math.cos(phi), si = Math.sin(phi), hx = (x - nx) / 2, hy = (y - ny) / 2, x1 = co * hx + si * hy, y1 = -si * hx + co * hy
      const grow = Math.sqrt(Math.max(1, (x1 / rx) ** 2 + (y1 / ry) ** 2)); rx *= grow; ry *= grow
      const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1) / (rx * rx * y1 * y1 + ry * ry * x1 * x1)))
      const ux = (k * rx * y1) / ry, uy = (-k * ry * x1) / rx, mx = co * ux - si * uy + (x + nx) / 2, my = si * ux + co * uy + (y + ny) / 2
      const a0 = Math.atan2((y1 - uy) / ry, (x1 - ux) / rx); let da = Math.atan2((-y1 - uy) / ry, (-x1 - ux) / rx) - a0
      if (sweep && da < 0) da += 2 * Math.PI; else if (!sweep && da > 0) da -= 2 * Math.PI
      curve((t) => { if (t === 1) return [nx, ny]; const a = a0 + da * t, p = rx * Math.cos(a), q = ry * Math.sin(a); return [mx + co * p - si * q, my + si * p + co * q] })
    } else i++ // unknown: skip a token
    cx = x; cy = y
  }
  const out = { len, subs }
  cache.set(d, out)
  return out
}
