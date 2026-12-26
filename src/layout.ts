// A deliberately small layout engine: stacks (row/column, gap, pad, align, one 'fill' size) and
// absolute x/y, plus wrapped text (src/lines.ts). Not CSS. ponytail: no flex-wrap/flex-grow ratios; evaluate Yoga if props need them.
import { graphemes, type Measurer } from './text'
import { breakLines, visibleEnd } from './lines'
import type { Box, Diagnostic, Node, Pad, Resolved, Source, StateOverride } from './model'

/** Same rule as font files (schema pattern on Node.src). */
export const IMAGE_SRC = /^(?![/\\])(?![a-zA-Z][\w+.-]*:)(?!.*\.\.)[\w./ -]+\.(png|jpe?g)$/

const pads = (p: Pad = 0) => (typeof p === 'number' ? [p, p, p, p] : p)

// Named nodes extend the address prefix; anonymous wrappers are transparent to addressing
// (they get a unique internal id from their parent's) so 'search.field' survives refactors.
const ids = (n: Node, prefix: string, parentId: string, index: number) => {
  const id = n.id ? (prefix ? `${prefix}.${n.id}` : n.id) : `${parentId}._${index}`
  return { id, kidPrefix: !n.id ? prefix : id === 'stage' ? '' : id } // stage children are addressed without 'stage.'
}

/**
 * The authored tree with each instance's active state applied (layout and paint overrides from
 * `states[name][part]`) and typed text substituted. Re-laid-out at every state change.
 */
export function applyStates(root: Node, active: Map<string, string>, text: Map<string, string>, forced = new Map<string, boolean>()): Node {
  const over = new Map<string, Partial<Node>>()
  const walk = (n: Node, prefix: string, parentId: string, index: number): Node => {
    const { id, kidPrefix } = ids(n, prefix, parentId, index)
    const st = active.get(id)
    if (st && n.states?.[st]) for (const [part, o] of Object.entries(n.states[st])) over.set(part ? `${id}.${part}` : id, o as Partial<Node>)
    const o = over.get(id)
    const out: Node = { ...n, ...o, layout: o?.layout ? { ...n.layout!, ...o.layout } : n.layout, font: o?.font && n.font ? { ...n.font, ...o.font } : n.font }
    const { anchor, ...rest } = (o ?? {}) as StateOverride
    if (anchor === 'center') { // the centre stays where it was: half of what each axis gains goes to either side
      delete (out as StateOverride).anchor
      if (typeof rest.width === 'number' && typeof n.width === 'number') out.x = (out.x ?? 0) + (n.width - rest.width) / 2
      if (typeof rest.height === 'number' && typeof n.height === 'number') out.y = (out.y ?? 0) + (n.height - rest.height) / 2
    }
    if (text.has(id)) out.text = text.get(id)
    if (forced.has(id)) out.hidden = forced.get(id)
    if (n.children) out.children = n.children.map((c, i) => walk(c, kidPrefix, id, i))
    return out
  }
  return walk({ ...root, id: 'stage' }, '', '', 0)
}

/** A source with one of its layout variants applied: new size, node changes by address (merged like states). */
export function applyLayout(src: Source, name: string, diagnostics: Diagnostic[]): Source {
  const v = src.layouts?.[name]
  if (!v) { diagnostics.push({ level: 'error', code: 'unknown-layout', message: `no layout "${name}" (has: ${Object.keys(src.layouts ?? {}).join(', ') || 'none'})` }); return src }
  const todo = new Map(Object.entries(v.nodes ?? {}))
  const walk = (n: Node, prefix: string, parentId: string, index: number): Node => {
    const { id, kidPrefix } = ids(n, prefix, parentId, index)
    const o = todo.get(id)
    todo.delete(id)
    const out: Node = o ? { ...n, ...o, layout: o.layout ? { ...n.layout!, ...o.layout } : n.layout, font: o.font ? { ...(n.font ?? { size: 16 }), ...o.font } : n.font } as Node : { ...n }
    if (n.children) out.children = n.children.map((c, i) => walk(c, kidPrefix, id, i))
    return out
  }
  const stage = walk({ ...src.stage, id: 'stage' }, '', '', 0)
  for (const k of todo.keys()) diagnostics.push({ level: 'error', code: 'layout-target', message: `layout "${name}": no node "${k}"`, path: `layouts.${name}.nodes.${k}` })
  return { ...src, size: v.size, stage: { ...stage, id: src.stage.id } }
}

export function layout(root: Node, size: [number, number], m: Measurer, diagnostics: Diagnostic[]): Resolved {
  const seen = new Set<string>()
  const intrinsic = new Map<Node, { w: number; h: number }>()

  // text shaping, wrapping and ellipsis, once per node: { graphemes, prefix advances, wrap, size }
  const shaped = new Map<Node, { gs: string[]; adv: number[]; wrap?: Resolved['wrap']; w: number; h: number }>()
  const shape = (n: Node) => {
    const hit = shaped.get(n)
    if (hit) return hit
    const f = n.font ?? { size: 16 }
    const lh = f.size * (f.lineHeight ?? 1.3)
    let gs = graphemes(n.text ?? ''), adv = m.advances(gs, f)
    const W = typeof n.width === 'number' ? n.width : n.maxWidth
    let out: { gs: string[]; adv: number[]; wrap?: Resolved['wrap']; w: number; h: number } = { gs, adv, w: adv.at(-1)!, h: lh }
    if (W !== undefined) {
      let lines = breakLines(gs, adv, W)
      if (n.maxLines && lines.length > n.maxLines) { // clamp, ending the last kept line with an ellipsis that fits
        const [s0, e0] = lines[n.maxLines - 1]
        const ell = m.advances(['…'], f)[1]
        let e = visibleEnd(gs, s0, e0)
        while (e > s0 && adv[e] - adv[s0] + ell > W + 0.01) e--
        gs = [...gs.slice(0, visibleEnd(gs, s0, e)), '…']
        adv = m.advances(gs, f)
        lines = breakLines(gs, adv, W)
      }
      const widest = (ls: [number, number][]) => Math.max(0, ...ls.map(([s0, e0]) => adv[visibleEnd(gs, s0, e0)] - adv[s0]))
      const w = typeof n.width === 'number' ? n.width : Math.min(W, widest(breakLines(gs, adv, Infinity))) // shrink to fit
      out = { gs, adv, w, h: lines.length * lh, wrap: { width: W, lineHeight: +lh.toFixed(3), ...(n.textAlign && n.textAlign !== 'start' ? { align: n.textAlign } : {}) } }
    }
    shaped.set(n, out)
    return out
  }

  const measure = (n: Node): { w: number; h: number } => {
    const hit = intrinsic.get(n)
    if (hit) return hit
    let w = 0, h = 0
    const kids = (n.children ?? []).filter((k) => !k.hidden) // hidden nodes take no space
    if (n.type === 'text') {
      ({ w, h } = shape(n))
    } else if (n.layout) {
      const [t, r, b, l] = pads(n.layout.pad)
      const sizes = kids.map(measure)
      const gap = (n.layout.gap ?? 0) * Math.max(0, kids.length - 1)
      if (n.layout.dir === 'column') {
        w = Math.max(0, ...sizes.map((s) => s.w)) + l + r
        h = sizes.reduce((a, s) => a + s.h, 0) + gap + t + b
      } else {
        w = sizes.reduce((a, s, i) => a + (kids[i].width === 'fill' ? 0 : s.w), 0) + gap + l + r
        h = Math.max(0, ...sizes.map((s) => s.h)) + t + b
      }
    } else {
      for (const k of kids) {
        const s = measure(k)
        w = Math.max(w, (k.x ?? 0) + s.w)
        h = Math.max(h, (k.y ?? 0) + s.h)
      }
    }
    if (typeof n.width === 'number') w = n.width
    if (n.height !== undefined) h = n.height
    const out = { w, h }
    intrinsic.set(n, out)
    return out
  }

  const place = (n: Node, x: number, y: number, prefix: string, parentId: string, index: number, w?: number): Resolved => {
    const { id, kidPrefix } = ids(n, prefix, parentId, index)
    if (seen.has(id)) diagnostics.push({ level: 'error', code: 'duplicate-id', message: `duplicate node id "${id}"`, path: id })
    seen.add(id)
    const size = measure(n)
    const box: Box = { x, y, w: w ?? size.w, h: size.h }
    const { children = [], layout: lay, width: _w, height: _h, x: _x, y: _y, id: _id, hidden, maxWidth: _mw, maxLines: _ml, textAlign: _ta, ...paint } = n
    const out: Resolved = { ...paint, id, box, children: [] }
    if (hidden) out.hidden = true
    if (n.screen && parentId !== 'stage') diagnostics.push({ level: 'warning', code: 'screen-nested', message: `"${id}" is marked screen but is not a direct child of the stage; it moves with the camera`, path: id })
    if (n.type === 'image') {
      if (!n.src || !IMAGE_SRC.test(n.src)) diagnostics.push({ level: 'error', code: 'image-src', message: `"${id}": image src ${JSON.stringify(n.src)} must be a relative path to a .png or .jpg inside the project (no URLs, absolute paths or ..)`, path: id })
      if (typeof n.width !== 'number' || typeof n.height !== 'number') diagnostics.push({ level: 'error', code: 'image-size', message: `"${id}": an image needs a numeric width and height`, path: id })
    }
    if (n.extrude !== undefined) {
      if (n.type !== 'rect' && n.type !== 'path') diagnostics.push({ level: 'error', code: 'extrude-type', message: `"${id}": only a rect or a path can be extruded, not a ${n.type}`, path: id })
      out.z ??= n.extrude // standing on the page unless raised
    }
    if (n.type === 'text') {
      const f = n.font ?? { size: 16 }
      const t = shape(n)
      out.graphemes = t.gs
      out.advances = t.adv.map((a) => +a.toFixed(3))
      const { ascent, descent } = m.vmetrics(f)
      const lineH = t.wrap ? t.wrap.lineHeight : box.h // first line's baseline; later lines add lineHeight
      out.baseline = +(y + (lineH - (ascent + descent)) / 2 + ascent).toFixed(3)
      if (t.wrap) out.wrap = t.wrap
      const gone = m.missing(n.text ?? '', f)
      if (gone.length) diagnostics.push({ level: 'warning', code: 'missing-glyph', message: `"${id}": ${f.family ?? 'the font'} has no glyph for ${[...new Set(gone)].join(' ')}; renderers substitute another font and measurement will be off`, path: id })
    }
    if (lay) {
      const [t, r, b, l] = pads(lay.pad)
      const innerW = box.w - l - r, innerH = box.h - t - b
      const gap = lay.gap ?? 0
      // justify: offset the whole run along the main axis by the free space (none when a child fills)
      const shownKids = children.filter((c) => !c.hidden)
      const run = (main: (s: { w: number; h: number }) => number) => shownKids.reduce((a, c) => a + main(measure(c)), 0) + gap * Math.max(0, shownKids.length - 1)
      const lead = (free: number) => (lay.justify === 'center' ? free / 2 : lay.justify === 'end' ? free : 0)
      if (lay.dir === 'column') {
        let cy = y + t + lead(Math.max(0, innerH - run((s) => s.h)))
        children.forEach((c, i) => {
          const cs = measure(c)
          const cw = c.width === 'fill' ? innerW : cs.w
          const cx = x + l + (lay.align === 'center' ? (innerW - cw) / 2 : lay.align === 'end' ? innerW - cw : 0)
          out.children.push(place(c, cx, cy, kidPrefix, id, i, cw))
          if (!c.hidden) cy += cs.h + gap // a hidden child waits in the slot it will open into
        })
      } else {
        const shown = children.filter((c) => !c.hidden)
        const fills = Math.max(1, shown.filter((c) => c.width === 'fill').length) // 'fill' children share what's left
        const fixed = shown.reduce((a, c) => a + (c.width === 'fill' ? 0 : measure(c).w), 0) + gap * Math.max(0, shown.length - 1)
        let cx = x + l + (shown.some((c) => c.width === 'fill') ? 0 : lead(Math.max(0, innerW - fixed)))
        children.forEach((c, i) => {
          const cs = measure(c)
          const cw = c.width === 'fill' ? Math.max(0, innerW - fixed) / fills : cs.w
          const cy = y + t + (lay.align === 'center' ? (innerH - cs.h) / 2 : lay.align === 'end' ? innerH - cs.h : 0)
          out.children.push(place(c, cx, cy, kidPrefix, id, i, cw))
          if (!c.hidden) cx += cw + gap
        })
      }
      // H04: content that no longer fits its stack is reported, never silently clipped
      for (const c of out.children) {
        if (!c.hidden && (c.box.x + c.box.w > x + box.w - r + 0.5 || c.box.y + c.box.h > y + box.h - b + 0.5))
          diagnostics.push({ level: 'warning', code: 'overflow', message: `"${c.id}" overflows "${id}"`, path: c.id })
      }
    } else {
      children.forEach((c, i) => out.children.push(place(c, x + (c.x ?? 0), y + (c.y ?? 0), kidPrefix, id, i, c.width === 'fill' ? box.w - (c.x ?? 0) : undefined)))
    }
    return out
  }

  return place({ ...root, id: 'stage', width: size[0], height: size[1] }, 0, 0, '', '', 0)
}

/** Depth-first index of resolved nodes by id. */
export function index(root: Resolved, out = new Map<string, Resolved>()) {
  out.set(root.id, root)
  for (const c of root.children) index(c, out)
  return out
}
