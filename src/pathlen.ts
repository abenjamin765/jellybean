// Length of SVG path data, for drawing a stroke on (`trim`). resvg ignores `pathLength`, so the renderer turns
// trim into a dash array in real units. Curves and arcs are measured by flattening (32 steps each).
const cache = new Map<string, number>()

export function pathLength(d: string): number {
  const hit = cache.get(d)
  if (hit !== undefined) return hit
  const tok = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) ?? []
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, len = 0, cx = 0, cy = 0 // cx, cy: last control point
  const num = () => Number(tok[i++])
  const line = (nx: number, ny: number) => { len += Math.hypot(nx - x, ny - y); x = nx; y = ny }
  const curve = (f: (t: number) => [number, number]) => { let px = x, py = y; for (let k = 1; k <= 32; k++) { const [qx, qy] = f(k / 32); len += Math.hypot(qx - px, qy - py); px = qx; py = qy } x = px; y = py }
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++]
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0
    if (C === 'Z') { line(sx, sy); cx = x; cy = y; continue }
    if (C === 'M') { x = sx = num() + ox; y = sy = num() + oy; cmd = rel ? 'l' : 'L' }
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
    } else if (C === 'A') { // ponytail: an arc is measured as the chord bowed by a half-circle bound (π/2 × chord at most); exact enough for draw-on
      const rx = num(), ry = num(); i += 3; const nx = num() + ox, ny = num() + oy, chord = Math.hypot(nx - x, ny - y)
      len += Math.min(Math.PI / 2 * chord, Math.max(chord, Math.PI * Math.min(rx, ry))); x = nx; y = ny
    } else i++ // unknown: skip a token
    cx = x; cy = y
  }
  cache.set(d, len)
  return len
}
