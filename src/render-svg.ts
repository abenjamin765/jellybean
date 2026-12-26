// Frame → SVG string. Pure and DOM-free: the browser player and the offline exporter call the
// same function, so what you preview is byte-for-byte what you export.
import { alignOffset, breakLines, visibleEnd } from './lines'
import { pathLength } from './pathlen'
import { gradient } from './timeline'
import type { Compiled, Frame, Resolved, Value } from './model'

const n3 = (v: number) => String(Math.round(v * 1000) / 1000)
/** Attribute value: everything that isn't a number we formatted ourselves is escaped (player renders via innerHTML). */
const at = (v: unknown) => esc(String(v))
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const CURSOR = 'M0 0 L0 22 L6 17 L10 26 L14 24 L10 15 L18 15 Z'
// Other cursor shapes, drawn around the hotspot (0, 0): a dark line over a white halo, like system cursors.
const lines = (d: string) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#111" stroke-width="1.6" stroke-linecap="round"/>`
const SHAPES: Record<string, (press: number) => string> = {
  cross: () => lines('M-10 0H10M0 -10V10'),
  text: () => lines('M-4 -11Q0 -11 0 -8V8Q0 11 -4 11M4 -11Q0 -11 0 -8M0 8Q0 11 4 11'),
  touch: (p) => `<circle r="${n3(17 * (1 - 0.15 * p))}" fill="#fff" fill-opacity="${n3(0.55 + 0.25 * p)}" stroke="#111" stroke-opacity="0.28" stroke-width="1.5"/>`,
}
/** Where the corner-radius handle sits, as an inset from the top-left corner on both axes: the corner arc's centre,
 *  but never closer to the corner than 12 px (so it can be grabbed at radius 0). Shared with the compiler, which
 *  keeps the cursor on it. */
export const radiusHandle = (w: number, h: number, r: number) => Math.max(12, Math.min(r, w / 2, h / 2))

/** A node's box at this frame: its resolved box, or the interpolated one during a layout transition. */
export function boxAt(n: Resolved, values: Record<string, Value>) {
  const g = (k: string, d: number) => (typeof values[`${n.id}:${k}`] === 'number' ? (values[`${n.id}:${k}`] as number) : d)
  return { x: g('bx', n.box.x), y: g('by', n.box.y), w: g('bw', n.box.w), h: g('bh', n.box.h) }
}

/** Where a named cursor is in world space: its track, else its own start, else the main cursor's. */
export function namedPos(c: Compiled, v: Record<string, Value>, name: string): [number, number] {
  const start = c.cursor.named?.[name]?.start ?? c.cursor.start, g = (k: string, d: number) => (typeof v[`cursor.${name}:${k}`] === 'number' ? v[`cursor.${name}:${k}`] as number : d)
  return [g('x', start[0]), g('y', start[1])]
}

/** `href` maps an image `src` to what the frame embeds: a URL in the player, a data URI for export. */
/** CSS border-radius on a box: one radius for both axes, clamped to half the shorter side (a pill, never an
 *  oval). SVG given only rx reuses it for ry and clamps each axis on its own, which stretches the corners. */
const corners = (r: number, w: number, h: number) => { const k = n3(Math.max(0, Math.min(r, w / 2, h / 2))); return `rx="${k}" ry="${k}"` }

/** WebGL depth passes (src/depth.ts): `view` is a world rect rendered at `scale`; `layer` picks one layer's subtree
 *  (else the base: everything but the layers); `hud` renders only screen nodes and the cursors, transparent. */
export interface DepthPass { layers: Set<string>; view?: [number, number, number, number]; scale?: number; layer?: string; hud?: { cursor: [number, number] | null; named?: Record<string, [number, number]> };
  /** An extruded layer is drawn in two passes: its shadow (on the plane it stands on) and its face, without one. */
  part?: 'face' | 'shadow' }

export function renderSVG(c: Compiled, f: Frame, o: { href?: (src: string) => string; depth?: DepthPass } = {}): string {
  const dp = o.depth
  const [W, H] = c.size
  const v = f.values
  const num = (key: string, d: number) => (typeof v[key] === 'number' ? (v[key] as number) : d)
  const defs: string[] = []
  // Lifted nodes (shared elements in flight) are drawn above the whole scene, carrying their
  // ancestors' opacity and translation (not ancestor scale).
  // exact: no scale above, so the box + translation is where it lands; screen: not under the camera
  type Inherit = { o: number; tx: number; ty: number; exact?: boolean; screen?: boolean }
  /** Entirely outside the frame (with `reach` around it)? Only answered when the position is exact. resvg panics on
   *  filtered or clipped content that lies wholly off the canvas, and it is invisible anyway, so it isn't drawn. */
  const offscreen = (inh: Inherit, x: number, y: number, w: number, h: number, reach: number) => {
    if (inh.exact === false) return false
    const v = dp?.view
    const [k, ox, oy, FW, FH] = v ? [1, -v[0], -v[1], v[2], v[3]] : inh.screen ? [1, 0, 0, W, H] : [z, W / 2 - cx * z, H / 2 - cy * z, W, H]
    const x0 = (x + inh.tx - reach) * k + ox, y0 = (y + inh.ty - reach) * k + oy, x1 = (x + inh.tx + w + reach) * k + ox, y1 = (y + inh.ty + h + reach) * k + oy
    return x1 < 0 || y1 < 0 || x0 > FW || y0 > FH
  }
  /** A rect's box trimmed to the frame plus `reach` (exact positions only; null: leave it as is). resvg panics on a
   *  translucent group holding filtered content and a rect far larger than the canvas, so huge backdrops are cut down
   *  to what can be seen: the cut edges lie outside the frame, so nothing visible changes. */
  const toFrame = (inh: Inherit, x: number, y: number, w: number, h: number, reach: number) => {
    if (inh.exact === false || dp?.view) return null
    const [k, ox, oy] = inh.screen ? [1, 0, 0] : [z, W / 2 - cx * z, H / 2 - cy * z]
    const fx0 = (-ox) / k - inh.tx - reach, fy0 = (-oy) / k - inh.ty - reach, fx1 = (W - ox) / k - inh.tx + reach, fy1 = (H - oy) / k - inh.ty + reach
    if (x >= fx0 && y >= fy0 && x + w <= fx1 && y + h <= fy1) return null
    const x0 = Math.max(x, fx0), y0 = Math.max(y, fy0), x1 = Math.min(x + w, fx1), y1 = Math.min(y + h, fy1)
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
  }
  const lifted: [Resolved, Inherit][] = []
  /** Children in drawing order: by `order` (animatable), ties in source order. */
  const byOrder = (cs: Resolved[]) => cs.some((ch) => ch.order !== undefined || typeof v[`${ch.id}:order`] === 'number')
    ? cs.map((ch, i) => [num(`${ch.id}:order`, ch.order ?? 0), i, ch] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((e) => e[2]) : cs

  const blend = (n: Resolved) => (n.blend ? ` style="mix-blend-mode:${n.blend === 'multiply' ? 'multiply' : 'screen'}"` : '')
  const node = (n: Resolved, inh: Inherit = { o: 1, tx: 0, ty: 0 }, top = false): string => {
    // depth passes: a layer is drawn only in its own pass; the passes to a layer keep ancestors' transforms, not their bodies
    let bodyless = false
    if (dp && !top) {
      const own = dp.layers.has(n.id)
      if (dp.layer === undefined) { if (own) return '' }
      else if (n.id !== dp.layer) {
        if (own) return ''
        if (n.id === c.scene.id || dp.layer.startsWith(`${n.id}.`)) bodyless = true
        else if (!n.id.startsWith(`${dp.layer}.`)) return ''
      }
    }
    const opacity = num(`${n.id}:opacity`, n.opacity ?? 1) * num(`${n.id}:vis`, n.hidden ? 0 : 1)
    if (opacity <= 0.001) return ''
    const tx = num(`${n.id}:tx`, 0), ty = num(`${n.id}:ty`, 0), s = num(`${n.id}:scale`, 1), rot = num(`${n.id}:rotate`, n.rotate ?? 0)
    if (!top && num(`${n.id}:lift`, 0) > 0.5) { lifted.push([n, inh]); return '' }
    const here: Inherit = { o: inh.o * opacity, tx: inh.tx + tx, ty: inh.ty + ty, exact: inh.exact !== false && s === 1 && !rot, screen: inh.screen }
    const { x, y, w, h } = boxAt(n, v)
    const radius = num(`${n.id}:radius`, n.radius ?? 0)
    let tf = ''
    if (tx || ty) tf += `translate(${n3(tx)} ${n3(ty)})`
    if (s !== 1 || rot) tf += ` translate(${n3(x + w / 2)} ${n3(y + h / 2)})${rot ? ` rotate(${n3(rot)})` : ''}${s !== 1 ? ` scale(${n3(s)})` : ''} translate(${n3(-x - w / 2)} ${n3(-y - h / 2)})`
    const fill = (v[`${n.id}:fill`] as string | undefined) ?? n.fill
    const stroke = (v[`${n.id}:stroke`] as string | undefined) ?? n.stroke
    const sw = num(`${n.id}:strokeWidth`, n.strokeWidth ?? 1)
    const grad = (s: string | undefined, which: string) => {
      const g = s && s[0] !== '#' ? gradient(s) : undefined
      if (!g) return s
      const gid = `gr-${n.id}-${which}`, st = g.stops.map(([col, o]) => `<stop offset="${n3(o)}" stop-color="${at(col)}"/>`).join('')
      // in user space, laid out like CSS (the gradient line through the centre, long enough to reach the corners), so
      // the paint stays put when the shape is trimmed to the frame
      const r = (g.angle * Math.PI) / 180, sx = Math.sin(r), sy = -Math.cos(r), L = Math.abs(w * sx) + Math.abs(h * sy), mx = x + w / 2, my = y + h / 2
      defs.push(g.kind === 'linear'
        ? `<linearGradient id="${at(gid)}" gradientUnits="userSpaceOnUse" x1="${n3(mx - (sx * L) / 2)}" y1="${n3(my - (sy * L) / 2)}" x2="${n3(mx + (sx * L) / 2)}" y2="${n3(my + (sy * L) / 2)}">${st}</linearGradient>`
        : `<radialGradient id="${at(gid)}" gradientUnits="userSpaceOnUse" cx="${n3(mx)}" cy="${n3(my)}" r="${n3(Math.max(w, h) / 2)}">${st}</radialGradient>`)
      return `url(#${gid})`
    }
    const paint = (dflt: string) => `fill="${at(grad(fill, 'f') ?? dflt)}"${stroke && stroke !== 'none' ? ` stroke="${at(grad(stroke, 's')!)}" stroke-width="${n3(sw)}"` : ''}`
    let body = ''
    if (n.type === 'rect') {
      let filter = ''
      // the shadow animates through shadowY / shadowBlur / shadowOpacity (a card lifting off the board)
      const sh0 = n.shadow ?? { y: 0, blur: 0, color: '#000000', opacity: 0 }
      const sh = { ...sh0, y: num(`${n.id}:shadowY`, sh0.y), blur: num(`${n.id}:shadowBlur`, sh0.blur), opacity: num(`${n.id}:shadowOpacity`, sh0.opacity) }
      if (dp?.part && n.id === dp.layer) sh.opacity = 0 // a solid casts its own
      if (sh.opacity > 0.001) {
        // The filter region is the shadow's own reach (3σ around the box, shifted by dy), not a
        // generous percentage: blur cost scales with region area (ADR: 288 → measured below).
        const r = 1.5 * sh.blur, top = Math.min(0, sh.y) - r, bottom = Math.max(0, sh.y) + r
        defs.push(`<filter id="sh-${at(n.id)}" filterUnits="userSpaceOnUse" x="${n3(x - r)}" y="${n3(y + top)}" width="${n3(w + 2 * r)}" height="${n3(h + bottom - top)}"><feDropShadow dx="0" dy="${at(sh.y)}" stdDeviation="${at(sh.blur / 2)}" flood-color="${at(sh.color)}" flood-opacity="${at(sh.opacity)}"/></filter>`)
        filter = ` filter="url(#sh-${at(n.id)})"`
      }
      // strokes are drawn inside the box, like CSS borders
      const i = stroke && stroke !== 'none' ? sw / 2 : 0
      const reach = sh.opacity > 0.001 ? 1.5 * sh.blur + Math.abs(sh.y) : sw
      if (!offscreen(here, x, y, w, h, reach)) {
        const b = w * h * z * z > 4 * W * H ? toFrame(here, x, y, w, h, reach + radius + 8) ?? { x, y, w, h } : { x, y, w, h }
        body = `<rect x="${n3(b.x + i)}" y="${n3(b.y + i)}" width="${n3(b.w - 2 * i)}" height="${n3(b.h - 2 * i)}" ${corners(radius, w - 2 * i, h - 2 * i)} ${paint('none')}${filter}/>`
      }
    } else if (n.type === 'text' && n.graphemes) {
      const swapped = typeof v[`${n.id}:text`] === 'string' && v[`${n.id}:text`] !== n.text ? [...(v[`${n.id}:text`] as string)] : undefined // set(t, 'text', s): a step
      const chars = num(`${n.id}:chars`, (swapped ?? n.graphemes).length)
      const text = (swapped ?? n.graphemes).slice(0, Math.round(chars)).join('')
      const ft = n.font ?? { size: 16 }
      const run = (tx: number, ty: number, str: string) => `<text x="${n3(tx)}" y="${n3(ty)}" font-family="${at(ft.family ?? c.fonts[0]?.family)}" font-size="${at(ft.size)}" font-weight="${at(num(`${n.id}:weight`, ft.weight ?? 400))}"${ft.style === 'italic' ? ' font-style="italic"' : ''}${ft.letterSpacing ? ` letter-spacing="${n3(ft.letterSpacing)}"` : ''} ${paint('#000')} xml:space="preserve">${esc(str)}</text>`
      const by = y + n.baseline! - n.box.y
      if (n.wrap && !swapped) { // wrap what is shown so far: a word being typed moves down when it overflows
        const shown = n.graphemes.slice(0, Math.round(chars)), adv = n.advances!
        body = breakLines(shown, adv, n.wrap.width).map(([s0, e0], k) => {
          const e = visibleEnd(shown, s0, e0)
          return e > s0 ? run(x + alignOffset(n.wrap!.align, w, adv[e] - adv[s0]), by + k * n.wrap!.lineHeight, shown.slice(s0, e).join('')) : ''
        }).join('')
      } else if (text) body = run(x, by, text)
    } else if (n.type === 'image' && n.src) {
      if (!offscreen(here, x, y, w, h, 0)) {
        const par = n.fit === 'contain' ? 'xMidYMid meet' : n.fit === 'fill' ? 'none' : 'xMidYMid slice'
        defs.push(`<clipPath id="im-${at(n.id)}"><rect x="${n3(x)}" y="${n3(y)}" width="${n3(w)}" height="${n3(h)}" ${corners(radius, w, h)}/></clipPath>`)
        body = `<image href="${at(o.href ? o.href(n.src) : n.src)}" x="${n3(x)}" y="${n3(y)}" width="${n3(w)}" height="${n3(h)}" preserveAspectRatio="${par}" clip-path="url(#im-${at(n.id)})"/>`
      }
    } else if (n.chrome) {
      body = chrome(n.chrome)
    } else if (n.type === 'path' && n.d) {
      const trim = num(`${n.id}:trim`, n.trim ?? 1), L = trim < 0.999 ? pathLength(n.d) : 0
      const dash = trim < 0.999 ? ` stroke-dasharray="${n3(Math.max(0, trim) * L)} ${n3(L + 1)}"` : ''
      if (trim > 0.001) body = `<path transform="translate(${n3(x)} ${n3(y)})" d="${at(n.d)}" ${paint('none')}${dash}/>`
    }
    if (bodyless) body = ''
    // text and paths wholly outside the frame aren't drawn either: besides saving work, it keeps a translucent group's
    // bounds small (resvg sizes an opacity layer to its group's content, and a far-flung one at high zoom draws blank or crashes)
    if (body && (n.type === 'text' || n.type === 'path') && offscreen(here, x, y, w, h, sw + 3 * num(`${n.id}:blur`, n.blur ?? 0))) body = ''
    const so = num(`${n.id}:so`, 1) // surface (own body) opacity
    if (so <= 0.001) body = ''
    else if (so < 0.999 && body) body = `<g opacity="${n3(so)}">${body}</g>`
    const cs = num(`${n.id}:cs`, 1), ctx = num(`${n.id}:ctx`, 0), cty = num(`${n.id}:cty`, 0), co = num(`${n.id}:co`, 1)
    const inner: Inherit = cs !== 1 || ctx || cty ? { ...here, exact: false } : here
    let kids = n.clip && offscreen(here, x, y, w, h, 0) ? '' : byOrder(n.children).map((ch) => node(ch, inner)).join('') // clipped away entirely
    if (co <= 0.001) kids = ''
    else if (kids && (cs !== 1 || ctx || cty || co < 0.999)) // content transform (morphs): p → p·cs + (ctx, cty)
      kids = `<g${cs !== 1 || ctx || cty ? ` transform="translate(${n3(ctx)} ${n3(cty)}) scale(${n3(cs)})"` : ''}${co < 0.999 ? ` opacity="${n3(co)}"` : ''}>${kids}</g>`
    if (n.clip && kids) {
      defs.push(`<clipPath id="cl-${at(n.id)}"><rect x="${n3(x)}" y="${n3(y)}" width="${n3(w)}" height="${n3(h)}" ${corners(radius, w, h)}/></clipPath>`)
      kids = `<g clip-path="url(#cl-${at(n.id)})">${kids}</g>`
    }
    const blur = num(`${n.id}:blur`, n.blur ?? 0)
    if (blur > 0.05 && (body || kids)) { // the region reaches 3σ past the content's own bounds (objectBoundingBox can't take px, so it is userSpace)
      const r = 3 * blur, ext = { x0: x, y0: y, x1: x + w, y1: y + h }
      const grow = (m: Resolved) => { const b = boxAt(m, v); if (b.w || b.h) { ext.x0 = Math.min(ext.x0, b.x); ext.y0 = Math.min(ext.y0, b.y); ext.x1 = Math.max(ext.x1, b.x + b.w); ext.y1 = Math.max(ext.y1, b.y + b.h) } m.children.forEach(grow) }
      if (!n.clip) n.children.forEach(grow) // ponytail: resting boxes of the subtree (children's own tx/ty and scale aren't counted); pad with blur
      defs.push(`<filter id="bl-${at(n.id)}" filterUnits="userSpaceOnUse" x="${n3(ext.x0 - r)}" y="${n3(ext.y0 - r)}" width="${n3(ext.x1 - ext.x0 + 2 * r)}" height="${n3(ext.y1 - ext.y0 + 2 * r)}"><feGaussianBlur stdDeviation="${n3(blur)}"/></filter>`)
      body = `<g filter="url(#bl-${at(n.id)})">${body}${kids}</g>`; kids = ''
    }
    const attrs = `${tf ? ` transform="${tf.trim()}"` : ''}${opacity < 1 ? ` opacity="${n3(opacity)}"` : ''}${blend(n)}`
    // a raised depth layer casts a soft shadow that grows with its height (WebGL only: the SVG renderer is flat)
    const lz = dp && n.id === dp.layer ? num(`${n.id}:z`, n.z ?? 0) : 0
    if (lz > 0.5 && dp?.part !== 'face') {
      defs.push(`<filter id="lz-${at(n.id)}" filterUnits="userSpaceOnUse" x="${n3(x - 3 * lz - 40)}" y="${n3(y - 3 * lz - 40)}" width="${n3(w + 6 * lz + 80)}" height="${n3(h + 6 * lz + 80)}">${dp?.part === 'shadow'
        ? `<feGaussianBlur in="SourceAlpha" stdDeviation="${n3(4 + lz * 0.18)}"/><feOffset dy="${n3(lz * 0.25)}" result="b"/><feFlood flood-color="#0b1020" flood-opacity="${n3(Math.min(0.22, lz / 400))}"/><feComposite in2="b" operator="in"/>`
        : `<feDropShadow dx="0" dy="${n3(lz * 0.25)}" stdDeviation="${n3(4 + lz * 0.18)}" flood-color="#0b1020" flood-opacity="${n3(Math.min(0.22, lz / 400))}"/>`}</filter>`)
      return `<g id="${at(n.id)}"${attrs}><g filter="url(#lz-${at(n.id)})">${body}${kids}</g></g>`
    }
    return `<g id="${at(n.id)}"${attrs}>${body}${kids}</g>`
  }

  /** Design-tool selection chrome around another node, following its box (or, for text, the characters shown). */
  let byId: Map<string, Resolved> | undefined
  const chrome = (ch: NonNullable<Resolved['chrome']>) => {
    if (!byId) { byId = new Map(); const walk = (r: Resolved) => { byId!.set(r.id, r); r.children.forEach(walk) }; walk(c.scene) }
    const t = byId.get(ch.of)
    if (!t || num(`${t.id}:opacity`, t.opacity ?? 1) * num(`${t.id}:vis`, t.hidden ? 0 : 1) <= 0.001) return ''
    let { x, y, w, h } = boxAt(t, v)
    if (t.type === 'text' && t.advances && !t.wrap) w = Math.max(1, t.advances[Math.round(num(`${t.id}:chars`, t.graphemes!.length))] ?? w)
    x += num(`${t.id}:tx`, 0), y += num(`${t.id}:ty`, 0)
    const col = at(ch.color ?? '#2f80ed')
    let out = `<rect x="${n3(x)}" y="${n3(y)}" width="${n3(w)}" height="${n3(h)}" fill="none" stroke="${col}" stroke-width="1.5"/>`
    if (ch.radius) {
      const o = radiusHandle(w, h, num(`${t.id}:radius`, t.radius ?? 0))
      out += `<circle cx="${n3(x + o)}" cy="${n3(y + o)}" r="5" fill="#fff" stroke="${col}" stroke-width="1.5"/>`
    }
    if (ch.handles) for (const [hx, hy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]])
      out += `<rect x="${n3(hx - 5)}" y="${n3(hy - 5)}" width="10" height="10" fill="#fff" stroke="${col}" stroke-width="1.5"/>`
    if (ch.size) {
      const label = `${Math.round(w)} × ${Math.round(h)}`, lw = label.length * 7.4 + 16 // ponytail: estimated width (no font metrics here); fine for digits
      out += `<rect x="${n3(x + w / 2 - lw / 2)}" y="${n3(y + h + 10)}" width="${n3(lw)}" height="22" rx="5" ry="5" fill="${col}"/>` +
        `<text x="${n3(x + w / 2)}" y="${n3(y + h + 25.5)}" font-family="${at(c.fonts[0]?.family ?? 'Inter')}" font-size="13" font-weight="500" fill="#fff" text-anchor="middle" xml:space="preserve">${label}</text>`
    }
    return out
  }

  const cx = num('camera:cx', W / 2), cy = num('camera:cy', H / 2), z = num('camera:zoom', 1)
  // the cursor actor drawn at screen point (px, py): click pulse ring (the touch cursor's is a soft filled ripple), then the shape
  const cursorAt = (px: number, py: number) => {
    const k = (H / 720) * 1.25 * (1 - 0.12 * num('cursor:press', 0))
    const cursorOpacity = num('cursor:opacity', 1)
    const pulse = num('cursor:pulse', 0), touch = v['cursor:shape'] === 'touch'
    const ring = pulse > 0.001 && pulse < 0.999 && cursorOpacity > 0.001
      ? `<circle cx="${n3(px)}" cy="${n3(py)}" r="${n3((H / 720) * (touch ? 17 + 22 * pulse : 4 + 20 * pulse))}" fill="${touch ? '#111' : 'none'}" fill-opacity="${n3(0.12 * (1 - pulse))}" stroke="${touch ? '#111' : '#2f80ed'}" stroke-opacity="${n3((touch ? 0.25 : 0.7) * (1 - pulse))}" stroke-width="${n3((H / 720) * 2)}"/>`
      : ''
    const shape = SHAPES[String(v['cursor:shape'] ?? 'arrow')] as ((p: number) => string) | undefined
    // a cursor wholly outside the frame is not drawn: resvg panics on an opacity layer with nothing on canvas
    const inFrame = px + 40 * k > 0 && py + 40 * k > 0 && px < W && py < H
    const cursor = cursorOpacity > 0.001 && inFrame
      ? `<g id="cursor" transform="translate(${n3(px)} ${n3(py)}) scale(${n3(shape ? H / 720 * 1.25 : k)})"${cursorOpacity < 1 ? ` opacity="${n3(cursorOpacity)}"` : ''}>${shape ? shape(num('cursor:press', 0)) : `<path d="${CURSOR}" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>`}</g>`
      : ''
    return ring + cursor
  }
  // named cursors (multiplayer): an arrow in the person's colour with a name tag, at a constant size like the main one
  const namedAt = (screen: (name: string) => [number, number] | undefined) => {
    let out = ''
    for (const [k, st] of Object.entries(c.cursor.named ?? {})) {
      const key = `cursor.${k}`, op = num(`${key}:opacity`, 0)
      if (op <= 0.001) continue
      const at0 = screen(k)
      if (!at0) continue
      const [qx, qy] = at0
      if (qx < -200 || qy < -100 || qx > W + 40 || qy > H + 40) continue
      const sc = (H / 720) * 1.25 * (1 - 0.12 * num(`${key}:press`, 0)), lw = st.label.length * 7.6 + 18 // ponytail: estimated label width (no font metrics here)
      out += `<g id="${at(key)}" transform="translate(${n3(qx)} ${n3(qy)}) scale(${n3(sc)})"${op < 1 ? ` opacity="${n3(op)}"` : ''}><path d="${CURSOR}" fill="${at(st.color)}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>` +
        `<rect x="13" y="22" width="${n3(lw)}" height="20" rx="6" ry="6" fill="${at(st.color)}"/><text x="${n3(13 + 9)}" y="36" font-family="${at(c.fonts[0]?.family ?? 'Inter')}" font-size="12" font-weight="600" fill="#fff" xml:space="preserve">${esc(st.label)}</text></g>`
    }
    return out
  }
  if (dp?.hud) { // screen layers + cursor, over the 3D frame
    const hud = c.scene.children.filter((n) => n.screen).map((n) => node(n, { o: 1, tx: 0, ty: 0, screen: true })).join('')
    const at0 = dp.hud.cursor, cur = at0 ? cursorAt(at0[0], at0[1]) : ''
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${hud}${namedAt((k) => dp.hud!.named?.[k])}${cur}</svg>`
  }
  if (dp?.view) { // one depth pass in world space: base (with background) or a single layer (transparent)
    let body = node({ ...c.scene, children: c.scene.children.filter((n) => !n.screen) }, { o: 1, tx: 0, ty: 0, exact: true })
    for (const [n, inh] of lifted) body += `<g transform="translate(${n3(inh.tx)} ${n3(inh.ty)})" opacity="${n3(inh.o)}"${blend(n)}>${node(n, inh, true)}</g>`
    const [vx, vy, vw, vh] = dp.view, sc = dp.scale ?? 1
    const bg = dp.layer === undefined ? `<rect x="${n3(vx)}" y="${n3(vy)}" width="${n3(vw)}" height="${n3(vh)}" fill="${at(c.background)}"/>` : ''
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(vw * sc)}" height="${Math.round(vh * sc)}" viewBox="${n3(vx)} ${n3(vy)} ${n3(vw)} ${n3(vh)}"><defs>${defs.join('')}</defs>${bg}${body}</svg>`
  }
  // screen-space layers (direct children of the stage) are drawn after the camera group, so it never moves them
  let scene = node({ ...c.scene, children: c.scene.children.filter((n) => !n.screen) })
  const hud = c.scene.children.filter((n) => n.screen).map((n) => node(n, { o: 1, tx: 0, ty: 0, screen: true })).join('')
  for (const [n, inh] of lifted) {
    const g = node(n, inh, true)
    scene += inh.o < 0.999 || inh.tx || inh.ty ? `<g transform="translate(${n3(inh.tx)} ${n3(inh.ty)})" opacity="${n3(inh.o)}"${blend(n)}>${g}</g>` : g
  }
  // The cursor lives in world space (so it aims true under any camera) and is drawn in screen
  // space at a constant size.
  const px = (num('cursor:x', c.cursor.start[0]) - cx) * z + W / 2
  const py = (num('cursor:y', c.cursor.start[1]) - cy) * z + H / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs><rect width="${W}" height="${H}" fill="${at(c.background)}"/><g id="camera" transform="translate(${n3(W / 2)} ${n3(H / 2)}) scale(${n3(z)}) translate(${n3(-cx)} ${n3(-cy)})">${scene}</g>${hud}${namedAt((k) => { const [x, y] = namedPos(c, v, k); return [(x - cx) * z + W / 2, (y - cy) * z + H / 2] })}${cursorAt(px, py)}</svg>`
}

