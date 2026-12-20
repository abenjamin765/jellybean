// Frame → SVG string. Pure and DOM-free: the browser player and the offline exporter call the
// same function, so what you preview is byte-for-byte what you export.
import { alignOffset, breakLines, visibleEnd } from './lines'
import type { Compiled, Frame, Resolved, Value } from './model'

const n3 = (v: number) => String(Math.round(v * 1000) / 1000)
/** Attribute value: everything that isn't a number we formatted ourselves is escaped (player renders via innerHTML). */
const at = (v: unknown) => esc(String(v))
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const CURSOR = 'M0 0 L0 22 L6 17 L10 26 L14 24 L10 15 L18 15 Z'

/** A node's box at this frame: its resolved box, or the interpolated one during a layout transition. */
export function boxAt(n: Resolved, values: Record<string, Value>) {
  const g = (k: string, d: number) => (typeof values[`${n.id}:${k}`] === 'number' ? (values[`${n.id}:${k}`] as number) : d)
  return { x: g('bx', n.box.x), y: g('by', n.box.y), w: g('bw', n.box.w), h: g('bh', n.box.h) }
}

/** `href` maps an image `src` to what the frame embeds: a URL in the player, a data URI for export. */
/** CSS border-radius on a box: one radius for both axes, clamped to half the shorter side (a pill, never an
 *  oval). SVG given only rx reuses it for ry and clamps each axis on its own, which stretches the corners. */
const corners = (r: number, w: number, h: number) => { const k = n3(Math.max(0, Math.min(r, w / 2, h / 2))); return `rx="${k}" ry="${k}"` }

/** WebGL depth passes (src/depth.ts): `view` is a world rect rendered at `scale`; `layer` picks one layer's subtree
 *  (else the base: everything but the layers); `hud` renders only screen nodes and the cursor, transparent. */
export interface DepthPass { layers: Set<string>; view?: [number, number, number, number]; scale?: number; layer?: string; hud?: { cursor: [number, number] | null } }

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
  const lifted: [Resolved, Inherit][] = []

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
    const tx = num(`${n.id}:tx`, 0), ty = num(`${n.id}:ty`, 0), s = num(`${n.id}:scale`, 1)
    if (!top && num(`${n.id}:lift`, 0) > 0.5) { lifted.push([n, inh]); return '' }
    const here: Inherit = { o: inh.o * opacity, tx: inh.tx + tx, ty: inh.ty + ty, exact: inh.exact !== false && s === 1, screen: inh.screen }
    const { x, y, w, h } = boxAt(n, v)
    const radius = num(`${n.id}:radius`, n.radius ?? 0)
    let tf = ''
    if (tx || ty) tf += `translate(${n3(tx)} ${n3(ty)})`
    if (s !== 1) tf += ` translate(${n3(x + w / 2)} ${n3(y + h / 2)}) scale(${n3(s)}) translate(${n3(-x - w / 2)} ${n3(-y - h / 2)})`
    const fill = (v[`${n.id}:fill`] as string | undefined) ?? n.fill
    const stroke = (v[`${n.id}:stroke`] as string | undefined) ?? n.stroke
    const sw = num(`${n.id}:strokeWidth`, n.strokeWidth ?? 1)
    const paint = (dflt: string) => `fill="${at(fill ?? dflt)}"${stroke && stroke !== 'none' ? ` stroke="${at(stroke)}" stroke-width="${n3(sw)}"` : ''}`
    let body = ''
    if (n.type === 'rect') {
      let filter = ''
      if (n.shadow) {
        const sh = n.shadow
        // The filter region is the shadow's own reach (3σ around the box, shifted by dy), not a
        // generous percentage: blur cost scales with region area (ADR: 288 → measured below).
        const r = 1.5 * sh.blur, top = Math.min(0, sh.y) - r, bottom = Math.max(0, sh.y) + r
        defs.push(`<filter id="sh-${at(n.id)}" filterUnits="userSpaceOnUse" x="${n3(x - r)}" y="${n3(y + top)}" width="${n3(w + 2 * r)}" height="${n3(h + bottom - top)}"><feDropShadow dx="0" dy="${at(sh.y)}" stdDeviation="${at(sh.blur / 2)}" flood-color="${at(sh.color)}" flood-opacity="${at(sh.opacity)}"/></filter>`)
        filter = ` filter="url(#sh-${at(n.id)})"`
      }
      // strokes are drawn inside the box, like CSS borders
      const i = stroke && stroke !== 'none' ? sw / 2 : 0
      if (!offscreen(here, x, y, w, h, n.shadow ? 1.5 * n.shadow.blur + Math.abs(n.shadow.y) : sw))
        body = `<rect x="${n3(x + i)}" y="${n3(y + i)}" width="${n3(w - 2 * i)}" height="${n3(h - 2 * i)}" ${corners(radius, w - 2 * i, h - 2 * i)} ${paint('none')}${filter}/>`
    } else if (n.type === 'text' && n.graphemes) {
      const chars = num(`${n.id}:chars`, n.graphemes.length)
      const text = n.graphemes.slice(0, Math.round(chars)).join('')
      const ft = n.font ?? { size: 16 }
      const run = (tx: number, ty: number, str: string) => `<text x="${n3(tx)}" y="${n3(ty)}" font-family="${at(ft.family ?? c.fonts[0]?.family)}" font-size="${at(ft.size)}" font-weight="${at(num(`${n.id}:weight`, ft.weight ?? 400))}"${ft.style === 'italic' ? ' font-style="italic"' : ''}${ft.letterSpacing ? ` letter-spacing="${n3(ft.letterSpacing)}"` : ''} ${paint('#000')} xml:space="preserve">${esc(str)}</text>`
      const by = y + n.baseline! - n.box.y
      if (n.wrap) { // wrap what is shown so far: a word being typed moves down when it overflows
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
    } else if (n.type === 'path' && n.d) {
      body = `<path transform="translate(${n3(x)} ${n3(y)})" d="${at(n.d)}" ${paint('none')}/>`
    }
    if (bodyless) body = ''
    const so = num(`${n.id}:so`, 1) // surface (own body) opacity
    if (so <= 0.001) body = ''
    else if (so < 0.999 && body) body = `<g opacity="${n3(so)}">${body}</g>`
    const cs = num(`${n.id}:cs`, 1), ctx = num(`${n.id}:ctx`, 0), cty = num(`${n.id}:cty`, 0), co = num(`${n.id}:co`, 1)
    const inner: Inherit = cs !== 1 || ctx || cty ? { ...here, exact: false } : here
    let kids = n.clip && offscreen(here, x, y, w, h, 0) ? '' : n.children.map((ch) => node(ch, inner)).join('') // clipped away entirely
    if (co <= 0.001) kids = ''
    else if (kids && (cs !== 1 || ctx || cty || co < 0.999)) // content transform (morphs): p → p·cs + (ctx, cty)
      kids = `<g${cs !== 1 || ctx || cty ? ` transform="translate(${n3(ctx)} ${n3(cty)}) scale(${n3(cs)})"` : ''}${co < 0.999 ? ` opacity="${n3(co)}"` : ''}>${kids}</g>`
    if (n.clip && kids) {
      defs.push(`<clipPath id="cl-${at(n.id)}"><rect x="${n3(x)}" y="${n3(y)}" width="${n3(w)}" height="${n3(h)}" ${corners(radius, w, h)}/></clipPath>`)
      kids = `<g clip-path="url(#cl-${at(n.id)})">${kids}</g>`
    }
    const attrs = `${tf ? ` transform="${tf.trim()}"` : ''}${opacity < 1 ? ` opacity="${n3(opacity)}"` : ''}`
    // a raised depth layer casts a soft shadow that grows with its height (WebGL only: the SVG renderer is flat)
    const lz = dp && n.id === dp.layer ? num(`${n.id}:z`, n.z ?? 0) : 0
    if (lz > 0.5) {
      defs.push(`<filter id="lz-${at(n.id)}" filterUnits="userSpaceOnUse" x="${n3(x - 3 * lz - 40)}" y="${n3(y - 3 * lz - 40)}" width="${n3(w + 6 * lz + 80)}" height="${n3(h + 6 * lz + 80)}"><feDropShadow dx="0" dy="${n3(lz * 0.25)}" stdDeviation="${n3(4 + lz * 0.18)}" flood-color="#0b1020" flood-opacity="${n3(Math.min(0.22, lz / 400))}"/></filter>`)
      return `<g id="${at(n.id)}"${attrs}><g filter="url(#lz-${at(n.id)})">${body}${kids}</g></g>`
    }
    return `<g id="${at(n.id)}"${attrs}>${body}${kids}</g>`
  }

  const cx = num('camera:cx', W / 2), cy = num('camera:cy', H / 2), z = num('camera:zoom', 1)
  if (dp?.hud) { // screen layers + cursor, over the 3D frame
    const hud = c.scene.children.filter((n) => n.screen).map((n) => node(n, { o: 1, tx: 0, ty: 0, screen: true })).join('')
    const op = num('cursor:opacity', 1), k = (H / 720) * 1.25 * (1 - 0.12 * num('cursor:press', 0)), at0 = dp.hud.cursor
    const cur = at0 && op > 0.001 ? `<g id="cursor" transform="translate(${n3(at0[0])} ${n3(at0[1])}) scale(${n3(k)})"${op < 1 ? ` opacity="${n3(op)}"` : ''}><path d="${CURSOR}" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></g>` : ''
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${hud}${cur}</svg>`
  }
  if (dp?.view) { // one depth pass in world space: base (with background) or a single layer (transparent)
    let body = node({ ...c.scene, children: c.scene.children.filter((n) => !n.screen) }, { o: 1, tx: 0, ty: 0, exact: true })
    for (const [n, inh] of lifted) body += `<g transform="translate(${n3(inh.tx)} ${n3(inh.ty)})" opacity="${n3(inh.o)}">${node(n, inh, true)}</g>`
    const [vx, vy, vw, vh] = dp.view, sc = dp.scale ?? 1
    const bg = dp.layer === undefined ? `<rect x="${n3(vx)}" y="${n3(vy)}" width="${n3(vw)}" height="${n3(vh)}" fill="${at(c.background)}"/>` : ''
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(vw * sc)}" height="${Math.round(vh * sc)}" viewBox="${n3(vx)} ${n3(vy)} ${n3(vw)} ${n3(vh)}"><defs>${defs.join('')}</defs>${bg}${body}</svg>`
  }
  // screen-space layers (direct children of the stage) are drawn after the camera group, so it never moves them
  let scene = node({ ...c.scene, children: c.scene.children.filter((n) => !n.screen) })
  const hud = c.scene.children.filter((n) => n.screen).map((n) => node(n, { o: 1, tx: 0, ty: 0, screen: true })).join('')
  for (const [n, inh] of lifted) {
    const g = node(n, inh, true)
    scene += inh.o < 0.999 || inh.tx || inh.ty ? `<g transform="translate(${n3(inh.tx)} ${n3(inh.ty)})" opacity="${n3(inh.o)}">${g}</g>` : g
  }
  // The cursor lives in world space (so it aims true under any camera) and is drawn in screen
  // space at a constant size.
  const px = (num('cursor:x', c.cursor.start[0]) - cx) * z + W / 2
  const py = (num('cursor:y', c.cursor.start[1]) - cy) * z + H / 2
  const k = (H / 720) * 1.25 * (1 - 0.12 * num('cursor:press', 0))
  const cursorOpacity = num('cursor:opacity', 1)
  // a cursor wholly outside the frame is not drawn: resvg panics on an opacity layer with nothing on canvas
  const inFrame = px + 40 * k > 0 && py + 40 * k > 0 && px < W && py < H
  const cursor = cursorOpacity > 0.001 && inFrame
    ? `<g id="cursor" transform="translate(${n3(px)} ${n3(py)}) scale(${n3(k)})"${cursorOpacity < 1 ? ` opacity="${n3(cursorOpacity)}"` : ''}><path d="${CURSOR}" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></g>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs><rect width="${W}" height="${H}" fill="${at(c.background)}"/><g id="camera" transform="translate(${n3(W / 2)} ${n3(H / 2)}) scale(${n3(z)}) translate(${n3(-cx)} ${n3(-cy)})">${scene}</g>${hud}${cursor}</svg>`
}

