// Source → Compiled. Resolves layout and named targets, then expands every semantic cue into
// explicit property-track segments. After this step there is no "click" or "type", only numbers.
import { applyLayout, applyStates, IMAGE_SRC, index, layout } from './layout'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createMeasurer, graphemes, type Measurer } from './text'
import { alignOffset, breakLines, visibleEnd } from './lines'
import { DEFAULT_PROSODY, perform, revealStarts, typingDelay, wordSpans } from './score'
import { bind, type ParamValues } from './params'
import { evaluate, held, sample } from './timeline'
import { radiusHandle } from './render-svg'
import { ease as easeAt } from './timeline'
import { direct, resolveDirection, type Direction } from './direction'
import { PAINT_PROPS, type AudioEvent, type Box, type Compiled, type Cue, type CueInfo, type Diagnostic, type Ease, type Resolved, type Segment, type Source, type StateOverride, type Track, type Value } from './model'

export class CompileError extends Error {
  constructor(public diagnostics: Diagnostic[]) {
    super(diagnostics.filter((d) => d.level === 'error').map((d) => `${d.code}: ${d.message}${d.path ? ` (${d.path})` : ''}`).join('\n'))
  }
}

// Seeded PRNG (mulberry32): the only randomness allowed anywhere.
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const r3 = (v: number) => Math.round(v * 1000) / 1000
const BOX = { bx: 'x', by: 'y', bw: 'w', bh: 'h' } as const
/** What `set` can drive. Box props also take their authoring names (x, y, width, height). */
const NODE_PROPS = ['opacity', 'scale', 'rotate', 'tx', 'ty', 'fill', 'stroke', 'strokeWidth', 'radius', 'blur', 'trim', 'order', 'chars', 'text', 'weight', 'z', 'bx', 'by', 'bw', 'bh', 'vis', 'so', 'co', 'cs', 'ctx', 'cty', 'lift', 'shadowY', 'shadowBlur', 'shadowOpacity']
const CAMERA_PROPS = ['cx', 'cy', 'zoom', 'yaw', 'pitch', 'z']
const CURSOR_PROPS = ['x', 'y', 'opacity', 'shape', 'press', 'pulse']
const SET_ALIAS: Record<string, string> = { x: 'bx', y: 'by', width: 'bw', height: 'bh' }
const CURSOR_ARC: Ease = [0.5, 0, 0.25, 1] // y eases differently from x → a shallow, hand-like arc

export interface CompileOptions {
  baseDir: string
  measurer?: Measurer
  /** Values for the production's exposed parameters (`source.params`). */
  params?: ParamValues
  /** A direction preset name or object; overrides `source.direction`. */
  direction?: Direction | string
  /** One of the source's `layouts`. */
  layout?: string
}

/** How long a looping production takes to ease back to its first frame. */
const LOOP_RETURN = 700
const HEX = /^#[0-9a-fA-F]{3,8}$/

export function compile(source: Source, opts: CompileOptions): Compiled {
  const bound = bind(source, opts.params)
  const diagnostics: Diagnostic[] = bound.diagnostics
  const dir = resolveDirection(opts.direction ?? source.direction)
  const src = opts.layout ? applyLayout(bound.source, opts.layout, diagnostics) : bound.source
  const script = dir ? direct(src.script, dir) : src.script
  const motion: Ease = dir?.ease ?? 'house'
  const prosody = { ...DEFAULT_PROSODY, ...dir?.prosody }
  const err = (code: string, message: string, path?: string) => diagnostics.push({ level: 'error', code, message, path })
  if (src.version !== 1) err('version', `unsupported source version ${src.version}`)
  if (!(Number.isInteger(src.fps) && src.fps > 0)) err('fps', 'fps must be a positive integer')
  const [W, H] = src.size
  const m = opts.measurer ?? createMeasurer(src.fonts, opts.baseDir)
  const scene = layout(src.stage, src.size, m, diagnostics)
  const nodes = index(scene)
  const random = rng(src.seed)

  const tracks: Record<string, Track> = {}
  const cues: CueInfo[] = []
  const baseOf = (id: string, prop: string): Value => {
    if (id === 'camera') return prop === 'zoom' ? 1 : prop === 'cx' ? W / 2 : prop === 'yaw' || prop === 'pitch' || prop === 'z' ? 0 : H / 2
    if (id === 'cursor' || id.startsWith('cursor.')) {
      const st = id === 'cursor' ? start : src.cursors?.[id.slice(7)]?.start ?? start
      return prop === 'x' ? st[0] : prop === 'y' ? st[1] : prop === 'opacity' ? (id === 'cursor' ? 1 : 0) : prop === 'shape' ? 'arrow' : 0
    }
    const n = nodes.get(id)!
    if (prop === 'opacity') return n.opacity ?? 1
    if (prop === 'scale') return 1
    if (prop === 'rotate') return n.rotate ?? 0
    if (prop === 'shadowY' || prop === 'shadowBlur' || prop === 'shadowOpacity') return n.shadow?.[prop === 'shadowY' ? 'y' : prop === 'shadowBlur' ? 'blur' : 'opacity'] ?? 0
    if (prop === 'chars') return n.graphemes?.length ?? 0
    if (prop === 'fill') return n.fill ?? 'none'
    if (prop === 'stroke') return n.stroke ?? 'none'
    if (prop === 'radius') return n.radius ?? 0
    if (prop === 'blur') return n.blur ?? 0
    if (prop === 'trim') return n.trim ?? 1
    if (prop === 'order') return n.order ?? 0
    if (prop === 'text') return n.text ?? ''
    if (prop === 'vis') return n.hidden ? 0 : 1
    if (prop === 'so' || prop === 'co' || prop === 'cs') return 1
    if (prop === 'lift') return 0
    if (prop === 'z') return n.z ?? 0
    if (prop in BOX) return n.box[BOX[prop as keyof typeof BOX]]
    return 0 // tx, ty
  }
  /** Append a segment. `base` overrides the track's resting value if this cue creates the track. */
  const write = (id: string, prop: string, seg: Omit<Segment, 'cue'>, cue: string, base?: Value) => {
    const key = `${id}:${prop}`
    const tr = (tracks[key] ??= { base: base ?? baseOf(id, prop), segments: [] })
    const s: Segment = { ...seg, t0: Math.round(seg.t0), t1: Math.round(seg.t1), to: typeof seg.to === 'number' ? r3(seg.to) : seg.to, cue }
    tr.segments.push(s)
    if (retargeting) retargets.add(s)
    return s
  }
  // Layout motion may be interrupted: a relayout or morph that starts while an earlier layout move on the
  // same track is still running takes over from wherever that move is at that instant (evaluate already
  // plays the latest-started segment). Every other overlap is still a conflict.
  let retargeting = false
  const retargets = new Set<Segment>()
  const cameraFit = new Set<Segment>() // camera fits may be taken over by the camera following their targets' layout
  const tracking = new Set<Segment>() // …and that tracking may be taken over by the next camera cue
  const holds: NonNullable<Compiled['holds']> = []
  const aims: { seg: Segment; nodes: Resolved[] }[] = [] // camera.fit({ raised }): heights, filled in once every z is known
  const morphs: { a: Resolved; b: Resolved; sa: Set<string>; cue: string; t0: number; t1: number }[] = []
  const aimed = new Map<string, { path: string; ids: Set<string> }>() // cue id → the nodes it targets
  let current = '' // the cue being compiled
  const handed: [string, Segment][] = []
  const interrupts = new Set<Segment>() // set({ interrupt: true }) takes over a move still running on its track
  // camera.fit keeps framing its targets (the union of their boxes) until the next camera cue
  type Follow = { nodes: Resolved[]; pad: number; maxZoom: number; area?: [number, number, number, number]; cover?: boolean }
  let follow: Follow | undefined
  const fits: { nodes: Resolved[]; t: number; d: number; path: string }[] = []
  const framing = (f: Follow, geomOf: (n: Resolved) => { box: Box; hidden?: boolean }) => {
    const gs = f.nodes.map(geomOf), shown = gs.filter((g) => !g.hidden)
    const bs = (shown.length ? shown : gs).map((g) => g.box) // a target that has gone (hidden, morphed away) stops counting
    const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y))
    const x1 = Math.max(...bs.map((b) => b.x + b.w)), y1 = Math.max(...bs.map((b) => b.y + b.h))
    // frame into `area` (a screen rect, default the whole frame): fit its size, put the targets at its centre
    const [ax, ay, aw, ah] = f.area ?? [0, 0, W, H]
    const kx = aw / (x1 - x0 + f.pad * 2), ky = ah / (y1 - y0 + f.pad * 2)
    const zoom = Math.min(f.maxZoom, f.cover ? Math.max(kx, ky) : Math.min(kx, ky)) // cover: fill the area, cropping the targets' longer side
    return { cx: (x0 + x1) / 2 - (ax + aw / 2 - W / 2) / zoom, cy: (y0 + y1) / 2 - (ay + ah / 2 - H / 2) / zoom, zoom }
  }
  const retargetable = <A extends unknown[], R>(f: (...a: A) => R) => (...a: A): R => { const was = retargeting; retargeting = true; try { return f(...a) } finally { retargeting = was } }

  // ---- layout epochs: the scene is re-laid-out at every state change. Epoch 0 is the render
  // structure; each later epoch only contributes boxes, which become bx/by/bw/bh/vis tracks.
  type Geom = { box: Box; hidden: boolean; own?: boolean; weight?: number } // hidden: by itself or an ancestor; own: by itself; weight: text only
  const geoms = (root: Resolved, out = new Map<string, Geom>(), hiddenAbove = false) => {
    const hidden = hiddenAbove || !!root.hidden
    out.set(root.id, { box: root.box, hidden, own: !!root.hidden, ...(root.type === 'text' ? { weight: root.font?.weight ?? 400 } : {}) })
    for (const c of root.children) geoms(c, out, hidden)
    return out
  }
  const epochs: { t: number; boxes: Map<string, Geom> }[] = [{ t: -Infinity, boxes: geoms(scene) }]
  const epochAt = (t: number) => epochs.reduce((a, e) => (e.t <= t ? e : a), epochs[0])
  const geom = (node: Resolved, t: number) => epochAt(t).boxes.get(node.id) ?? { box: node.box, hidden: false }
  const active = new Map<string, string>() // instance id → active state
  const forced = new Map<string, boolean>() // node id → hidden, set by morphs (wins over states)
  const typed = new Map<string, string>() // text node id → typed content (kept across relayouts)
  const splitTexts: Resolved[] = []
  /** Word boxes follow their text node's box in every epoch. */
  const addWordBoxes = (boxes: Map<string, Geom>, text: Resolved) => {
    const tb = boxes.get(text.id)
    if (!tb) return
    for (const w of text.children) boxes.set(w.id, { box: { ...w.box, x: tb.box.x + (w.box.x - text.box.x), y: tb.box.y + (w.box.y - text.box.y) }, hidden: tb.hidden })
  }

  const parent = new Map<string, Resolved>()
  for (const nd of nodes.values()) for (const ch of nd.children) parent.set(ch.id, nd)
  const clipOf = (id: string) => { for (let p = parent.get(id); p; p = parent.get(p.id)) if (p.clip) return p.id; return '' }
  const subtree = (nd: Resolved, out = new Set<string>()) => { out.add(nd.id); nd.children.forEach((ch) => subtree(ch, out)); return out }

  /**
   * Relayout with the current states/forced visibility and turn the difference from the layout in
   * effect at t into tracks. Inside a clipping container the container's moving edge is the mask:
   * content entering alone is revealed by it (visible at once), content leaving stays until the edge
   * has passed over it, and content that replaces it swaps in only at the end of the move.
   * Outside a clip, leaving content clears first and entering content fades in as the space opens.
   */
  const relayout = retargetable((t: number, ld: number, cueId: string, path: string, label: string, exclude: Set<string> = new Set()) => {
    const found: Diagnostic[] = []
    const relaid = layout(applyStates(src.stage, active, typed, forced), src.size, m, found)
    for (const f of found) {
      const message = `${f.message} in ${label}`
      if (!diagnostics.some((x) => x.message === message)) diagnostics.push({ ...f, message })
    }
    const boxes = geoms(relaid)
    for (const text of splitTexts) addWordBoxes(boxes, text)
    const prev = epochAt(t).boxes
    let end = t
    const changes: { id: string; entering: boolean; clip: string }[] = []
    for (const [nid, g] of boxes) {
      const was = prev.get(nid)
      if (!was || !nodes.has(nid) || exclude.has(nid)) continue
      // a node riding an earlier morph that is still in flight moves on that morph's clock, and the flying
      // surface is re-aimed at the destination's new place, so they still land together
      const f = flights.find((fl) => fl.t1 > t && fl.sb.has(nid))
      const [t1, e]: [number, Ease] = f ? [f.t1, f.ease] : [t + ld, 'layout']
      let moved = false
      for (const [prop, k] of Object.entries(BOX))
        if (Math.abs(g.box[k] - was.box[k]) > 0.01) { write(nid, prop, { t0: t, t1, to: g.box[k], ease: e }, cueId); end = Math.max(end, t1); moved = true }
      if (f && moved && nid === f.b) {
        const B = g.box, s = B.w / f.A.w
        for (const [prop, k] of Object.entries(BOX)) write(f.a, prop, { t0: t, t1, to: B[k], ease: e }, cueId)
        write(f.a, 'cs', { t0: t, t1, to: s, ease: e }, cueId)
        write(f.a, 'ctx', { t0: t, t1, to: B.x - f.A.x * s, ease: e }, cueId)
        write(f.a, 'cty', { t0: t, t1, to: B.y - f.A.y * s, ease: e }, cueId)
      }
      // static font files can't interpolate weight: it switches at the middle of the reflow (ponytail: variable fonts would tween it)
      if (g.weight !== was.weight && g.weight !== undefined) write(nid, 'weight', { t0: t + ld / 2, t1: t + ld / 2, to: g.weight, ease: 'step' }, cueId, was.weight)
      if (!!g.own !== !!was.own) changes.push({ id: nid, entering: !g.own, clip: clipOf(nid) })
    }
    for (const ch of changes) {
      const mixed = ch.clip && changes.some((o) => o.clip === ch.clip && o.entering !== ch.entering)
      // no mask: a crossfade spread over the transition (a swap's labels overlap briefly in the middle); a short or
      // eased fade read as a pop at 30 fps
      const win = !ch.clip ? (ch.entering ? [0.4, 1] : [0, 0.6])
        : mixed ? (ch.entering ? [0.75, 1] : [0.65, 1]) // replaced: the edge closes over the old content, then they swap
        : ch.entering ? [0, 0.12] : [0.6, 1] // revealed / covered by the moving edge
      write(ch.id, 'vis', { t0: t + ld * win[0], t1: t + ld * win[1], to: ch.entering ? 1 : 0, ease: 'linear' }, cueId)
      end = Math.max(end, t + ld * win[1])
    }
    if (follow) {
      const f = follow
      const next = framing(f, (n) => boxes.get(n.id) ?? { box: n.box }), was = framing(f, (n) => geom(n, t))
      if ((['cx', 'cy', 'zoom'] as const).some((k) => Math.abs(next[k] - was[k]) > (k === 'zoom' ? 0.001 : 0.5))) {
        // finish no earlier than a camera move already under way
        const running = ['cx', 'cy', 'zoom'].map((k) => tracks[`camera:${k}`]?.segments.filter((g) => g.t0 <= t).at(-1)?.t1 ?? t)
        const t1 = Math.max(t + ld, ...running)
        for (const [prop, to] of Object.entries(next)) tracking.add(write('camera', prop, { t0: t, t1, to, ease: 'layout' }, cueId))
        end = Math.max(end, t1)
      }
    }
    if (epochs.some((e) => e.t > t)) diagnostics.push({ level: 'warning', code: 'layout-order', message: `${label} at ${Math.round(t)} ms is earlier than a layout change compiled before it; targets resolved in between used the older layout`, path })
    epochs.push({ t, boxes })
    epochs.sort((x, y) => x.t - y.t)
    return { end, boxes }
  })
  const flights: { a: string; b: string; sb: Set<string>; A: Box; t1: number; ease: Ease }[] = []

  /**
   * Shared-element morph: `a` becomes `b`, a different node elsewhere in the tree. a's surface
   * (box, radius, fill) flies to b's geometry while both contents ride along on a uniform content
   * transform and crossfade; at the end b's own surface takes over. Both are lifted above the scene
   * while in flight. The rest of the layout reflows (a's slot closes, b's opens) like any relayout.
   */
  const morph = retargetable((a: Resolved, b: Resolved, t: number, d: number, ease: Ease, cueId: string, path: string) => {
    const A = geom(a, t).box
    forced.set(a.id, true)
    forced.set(b.id, false)
    const sa = subtree(a), sb = subtree(b)
    const { boxes } = relayout(t, d, cueId, path, `morph ${a.id} → ${b.id}`, new Set([...sa, ...sb]))
    const B = boxes.get(b.id)!.box
    const t1 = t + d
    flights.push({ a: a.id, b: b.id, sb, A, t1, ease })
    const seg = (to: Value, t0 = t, tt = t1, e: Ease = ease) => ({ t0, t1: tt, to, ease: tt === t0 ? 'step' as const : e })
    // a: surface to b's box/radius/fill; content mapped a → b; content out early; surface hands over at the end
    for (const [prop, k] of Object.entries(BOX)) write(a.id, prop, seg(B[k]), cueId)
    if ((a.radius ?? 0) !== (b.radius ?? 0)) write(a.id, 'radius', seg(b.radius ?? 0), cueId)
    if (a.fill && b.fill && a.fill !== b.fill) write(a.id, 'fill', seg(b.fill), cueId)
    const s = B.w / A.w
    write(a.id, 'cs', seg(s), cueId)
    write(a.id, 'ctx', seg(B.x - A.x * s), cueId)
    write(a.id, 'cty', seg(B.y - A.y * s), cueId)
    write(a.id, 'co', seg(0, t + d * 0.1, t + d * 0.45, 'in'), cueId) // holds, then hands over quickly: never a washed-out middle
    write(a.id, 'so', seg(0, t + d * 0.75, t1, 'linear'), cueId)
    write(a.id, 'vis', seg(0, t1, t1), cueId)
    // b: visible at once with its surface hidden; its box rides with a's (it clips b's content);
    // content starts mapped onto a and settles home; surface fades in as a's fades out
    write(b.id, 'vis', seg(1, t, t), cueId)
    write(b.id, 'so', seg(0, t, t), cueId, 0)
    write(b.id, 'so', seg(1, t + d * 0.75, t1, 'linear'), cueId)
    for (const [prop, k] of Object.entries(BOX)) { write(b.id, prop, seg(A[k], t, t), cueId); write(b.id, prop, seg(B[k]), cueId) }
    const r = A.w / B.w
    write(b.id, 'cs', seg(r, t, t), cueId); write(b.id, 'cs', seg(1), cueId)
    write(b.id, 'ctx', seg(A.x - B.x * r, t, t), cueId); write(b.id, 'ctx', seg(0), cueId)
    write(b.id, 'cty', seg(A.y - B.y * r, t, t), cueId); write(b.id, 'cty', seg(0), cueId)
    write(b.id, 'co', seg(0, t, t), cueId, 0); write(b.id, 'co', seg(1, t + d * 0.4, t + d * 0.75, 'out'), cueId)
    // b's parts land at their resolved places at once (they ride the content transform meanwhile)
    for (const id of sb) {
      if (id === b.id) continue
      const g = boxes.get(id), was = epochAt(t - 0.001).boxes.get(id)
      if (g && was) for (const [prop, k] of Object.entries(BOX)) if (Math.abs(g.box[k] - was.box[k]) > 0.01) write(id, prop, seg(g.box[k], t, t), cueId)
    }
    for (const id of [a.id, b.id]) { write(id, 'lift', seg(1, t, t), cueId); write(id, 'lift', seg(0, t1, t1), cueId) }
    return t1
  })

  /**
   * Keyed morph: `a` becomes `b` item by item. Nodes pair by key (a keyed item and the parts under it) or, outside
   * keyed items, by their path below the root. Kept items slide from their place in `a` to their place in `b`
   * (reorder), changed text crossfades, items only in `a` fade out where they stand while the rest close over them
   * (remove), items only in `b` fade in once their space has opened (insert).
   */
  const keyedMorph = retargetable((a: Resolved, b: Resolved, t: number, d: number, ease: Ease, cueId: string, path: string) => {
    const t1 = t + d
    const pairKeys = (root: Resolved) => {
      const out = new Map<string, Resolved>(), keyOf = new Map<string, string>()
      const walk = (n: Resolved, k: string) => {
        if (out.has(k)) err('duplicate-key', `key "${k.slice(1)}" is used twice in ${root.id} (${out.get(k)!.id} and ${n.id}): keys pair items across the whole morph, so each must be unique`, path)
        out.set(k, n); keyOf.set(n.id, k); for (const c of n.children) walk(c, c.key !== undefined ? `#${c.key}` : `${k}/${c.id.slice(n.id.length + 1)}`) }
      walk(root, '')
      return { out, keyOf }
    }
    const { out: A, keyOf: aKey } = pairKeys(a), { out: B } = pairKeys(b)
    const before = new Map([...subtree(a)].map((id) => [id, geom(nodes.get(id)!, t).box]))
    forced.set(a.id, true)
    forced.set(b.id, false)
    const { boxes } = relayout(t, d, cueId, path, `morph ${a.id} → ${b.id}`, new Set([...subtree(a), ...subtree(b)]))
    const seg = (to: Value, t0 = t, tt = t1, e: Ease = ease) => ({ t0, t1: tt, to, ease: tt === t0 ? 'step' as const : e })
    const moveBox = (id: string, from: Box | undefined, to: Box) => { for (const [prop, k] of Object.entries(BOX)) { if (from) write(id, prop, seg(from[k], t, t), cueId); write(id, prop, from ? seg(to[k]) : seg(to[k], t, t), cueId) } }
    const fadeIn = (n: Resolved, t0: number) => { write(n.id, 'opacity', seg(0, t, t), cueId); write(n.id, 'opacity', seg(n.opacity ?? 1, t0, t1, 'out'), cueId) }
    // b's nodes: kept ones start where their partner was; new ones fade in once space has opened (topmost of a new branch)
    const inserted = new Set<string>()
    for (const [k, n] of B) {
      const to = boxes.get(n.id)?.box ?? n.box, partner = A.get(k)
      // it starts where its partner is drawn: the partner's slot plus any translation it carries at t (a lifted tile)
      const was = partner && before.get(partner.id), dx = partner ? shift(partner.id, 'tx', t) - shift(n.id, 'tx', t) : 0, dy = partner ? shift(partner.id, 'ty', t) - shift(n.id, 'ty', t) : 0
      moveBox(n.id, was && { ...was, x: was.x + dx, y: was.y + dy }, to)
      if (!partner) {
        const p = parent.get(n.id)
        if (!p || !inserted.has(p.id)) fadeIn(n, t + d * 0.5)
        inserted.add(n.id)
      } else if (n.type === 'text' && partner.type === 'text' && partner.text !== n.text) { // changed text crossfades while both move
        moveBox(partner.id, before.get(partner.id), to)
        write(partner.id, 'opacity', seg(0, t, t + d * 0.5, 'in'), cueId)
        fadeIn(n, t + d * 0.3)
      } else { // the same thing: b's copy takes over at once (a container hands over only its own paint)
        write(partner.id, partner.children.length ? 'so' : 'opacity', seg(0, t, t), cueId)
        if (n.fill && partner.fill && n.fill !== partner.fill) { write(n.id, 'fill', seg(partner.fill, t, t), cueId); write(n.id, 'fill', seg(n.fill), cueId) }
      }
    }
    // a's items with no partner fade out where they stand, while the kept ones close over them (topmost of a removed branch)
    for (const [k, n] of A) {
      const p = parent.get(n.id)
      if (!B.has(k) && (!p || B.has(aKey.get(p.id) ?? ''))) write(n.id, 'opacity', seg(0, t, t + d * 0.5, 'in'), cueId)
    }
    write(b.id, 'vis', seg(1, t, t), cueId)
    write(a.id, 'vis', seg(0, t1, t1), cueId)
    for (const id of [a.id, b.id]) { write(id, 'lift', seg(1, t, t), cueId); write(id, 'lift', seg(0, t1, t1), cueId) }
    return t1
  })

  const start: [number, number] = [W * 0.82, H * 0.86]
  const named = src.cursors && Object.fromEntries(Object.entries(src.cursors).map(([k, v]) => [k, { color: v.color, label: v.label ?? k, ...(v.start && { start: v.start }) }]))
  // cursor actors: the default one ('cursor') and any named in src.cursors ('cursor.<name>'), each with its own
  // position, visibility and shape; a cue picks one with `who`
  type Actor = { pos: [number, number]; shown: boolean; shape: string; ease?: { x: Ease; y: Ease } }
  const actors = new Map<string, Actor>([['cursor', { pos: [...start], shown: true, shape: 'arrow' }]])
  for (const [k, v] of Object.entries(src.cursors ?? {})) actors.set(`cursor.${k}`, { pos: [...(v.start ?? start)], shown: false, shape: 'arrow', ease: v.ease && typeof v.ease === 'object' && 'x' in v.ease ? v.ease : v.ease && { x: v.ease, y: v.ease } })
  let A = 'cursor', S = actors.get('cursor')!
  let cursor = S.pos
  let n = 0

  // Targets resolve by exact id, else by a unique id suffix, so a prop's refs keep working
  // wherever the prop is nested.
  const target = (id: string, path: string): Resolved | undefined => {
    const node = resolveTarget(id, path)
    if (node && current) { const a = aimed.get(current) ?? { path, ids: new Set<string>() }; a.ids.add(node.id); aimed.set(current, a) }
    return node
  }
  const resolveTarget = (id: string, path: string): Resolved | undefined => {
    const exact = nodes.get(id)
    if (exact) return exact
    const tok = /^(.+)\.(w\d+(?:_2)?|c\d+)$/.exec(id) // a word (w3) or a letter (c3) of a text node, addressable before any reveal splits it
    if (tok) {
      const base = nodes.get(tok[1]) ?? [...nodes.entries()].find(([k]) => k.endsWith(`.${tok[1]}`))?.[1]
      if (base?.type === 'text' && base.graphemes) { splitWords(base, tok[2][0] === 'c'); const w = nodes.get(`${base.id}.${tok[2]}`); if (w) return w }
    }
    let hits = [...nodes.keys()].filter((k) => k.endsWith(`.${id}`))
    // …or with groups in between left out ('page.cafe' for 'world.page.bank.cafe'): the parts in order, the last one last
    if (!hits.length) { const want = id.split('.'); hits = [...nodes.keys()].filter((k) => { const ks = k.split('.'); if (ks[ks.length - 1] !== want[want.length - 1]) return false; let j = 0; for (const p of ks) if (p === want[j]) j++; return j === want.length }) }
    if (hits.length === 1) return nodes.get(hits[0])
    if (hits.length > 1) err('ambiguous-target', `"${id}" matches ${hits.join(', ')}`, path)
    else if (id === src.stage.id) err('missing-target', `"${id}" is the root of the stage: target its children, or wrap them in a group of their own`, path)
    else err('missing-target', `no node "${id}"; known: ${[...nodes.keys()].filter((k) => k.includes(id.split('.')[0])).slice(0, 8).join(', ') || '(none similar)'}`, path)
    return undefined
  }
  /** Where a target is at time t: its box in the layout in effect then (at rest, after any transition). */
  // a translation written so far (tx/ty of the node and its ancestors) at t: the cursor aims where the node is drawn, not its slot
  const shift = (id: string, prop: 'tx' | 'ty', t: number) => {
    let sum = 0
    for (let p: Resolved | undefined = nodes.get(id); p; p = parent.get(p.id)) sum += written(p.id, prop, t) ?? 0
    return sum
  }
  /** The value at t of a numeric track, as written so far (undefined: nothing has written it). */
  const written = (id: string, prop: string, t: number): number | undefined => {
    const tr = tracks[`${id}:${prop}`]
    if (!tr) return undefined
    const segs = tr.segments.filter((x) => x.t0 <= t).sort((a, b) => a.t0 - b.t0), s = segs.at(-1)
    if (!s) return typeof tr.base === 'number' ? tr.base : 0
    const from = (segs.at(-2)?.to ?? tr.base) as number, to = s.to as number
    return t >= s.t1 || s.ease === 'step' ? to : from + (to - from) * easeAt(s.ease, (t - s.t0) / (s.t1 - s.t0))
  }
  const center = (node: Resolved, t: number, path: string) => {
    const g = geom(node, t)
    if (g.hidden) diagnostics.push({ level: 'warning', code: 'hidden-target', message: `"${node.id}" is hidden at ${Math.round(t)} ms`, path })
    return [g.box.x + g.box.w / 2 + shift(node.id, 'tx', t), g.box.y + g.box.h / 2 + shift(node.id, 'ty', t)]
  }

  const move = (to: number[], t: number, id: string, duration?: number, path = '') => {
    if (path && !S.shown) diagnostics.push({ level: 'warning', code: 'hidden-cursor', message: `the cursor is hidden at ${Math.round(t)} ms but cue ${id} clicks or drags with it`, path })
    const dist = Math.hypot(to[0] - cursor[0], to[1] - cursor[1])
    if (dist < 1) return t
    const d = duration ?? Math.min(1100, Math.max(450, 350 + dist * 0.6))
    write(A, 'x', { t0: t, t1: t + d, to: to[0], ease: S.ease?.x ?? motion }, id)
    write(A, 'y', { t0: t, t1: t + d, to: to[1], ease: S.ease?.y ?? CURSOR_ARC }, id)
    cursor[0] = to[0], cursor[1] = to[1]
    return t + d
  }

  /** Split a text node into per-word text children so each word can carry its own tracks. */
  const wordOf = new Map<string, number>() // word part id → word index
  const splitWords = (node: Resolved, letters = false) => {
    if (node.type !== 'text' || !node.graphemes) return node.children
    const gs = node.graphemes, adv = node.advances!
    const words: Resolved[] = []
    // wrapped text: each word sits on its line (start of line, alignment, line height)
    const lines = node.wrap ? breakLines(gs, adv, node.wrap.width) : [[0, gs.length] as [number, number]]
    const lineOf = (i: number) => Math.max(0, lines.findIndex(([s0, e0]) => i >= s0 && i < e0))
    const lh = node.wrap?.lineHeight ?? node.box.h
    const lineX = (k: number) => { const [s0, e0] = lines[k]; return node.wrap ? alignOffset(node.wrap.align, node.box.w, adv[visibleEnd(gs, s0, e0)] - adv[s0]) - adv[s0] : 0 }
    // token ids: word i (whitespace-separated, as the score counts them) is `w{i}`; a word broken across lines
    // at a dash continues as `w{i}_2`
    const spans = wordSpans(gs)
    let i = 0
    while (i < gs.length) {
      if (gs[i] === ' ' || gs[i] === '\n') { i++; continue }
      let j = i
      while (j < gs.length && gs[j] !== ' ' && gs[j] !== '\n' && (j === i || lineOf(j) === lineOf(i)) && !(letters && j > i)) j++
      const wg = gs.slice(i, j), k = lineOf(i)
      const wi = spans.findIndex(([s0, e0]) => i >= s0 && i < e0)
      const w: Resolved = {
        id: letters ? `${node.id}.c${i}` : `${node.id}.w${wi}${i > spans[wi][0] ? '_2' : ''}`, type: 'text', text: wg.join(''), font: node.font, fill: node.fill,
        box: { x: node.box.x + lineX(k) + adv[i], y: node.box.y + k * lh, w: adv[j] - adv[i], h: lh }, baseline: r3(node.baseline! + k * lh),
        graphemes: wg, advances: adv.slice(i, j + 1).map((a) => r3(a - adv[i])), children: [],
      }
      words.push(w)
      if (!letters) wordOf.set(w.id, wi)
      nodes.set(w.id, w)
      i = j
    }
    Object.assign(node, { type: 'group', text: undefined, graphemes: undefined, advances: undefined, children: words })
    splitTexts.push(node)
    for (const e of epochs) addWordBoxes(e.boxes, node)
    return words
  }

  const audio: AudioEvent[] = []
  let hits: number[] = []
  const run = (cue: Cue, t: number, path: string): number => {
    if ('seq' in cue) return cue.seq.reduce((at, c, i) => run(c, at, `${path}.seq[${i}]`), t)
    if ('par' in cue) return Math.max(t, ...cue.par.map((c, i) => run(c, t + i * (cue.stagger ?? 0), `${path}.par[${i}]`)))
    if ('wait' in cue) return t + cue.wait
    const id = `c${n++}`
    hits = []
    current = id
    const end = action(cue, t, id, path)
    current = ''
    // sound lands on the cue's moments of impact (recorded by the action), else its start
    for (const snd of [cue.sound ?? []].flat()) for (const h of hits.length ? hits : [t]) {
      const { delay = 0, voice, ...rest } = typeof snd === 'string' ? { voice: snd } : snd
      audio.push({ t: r3(h + delay), voice, ...rest })
    }
    cues.push({ id, action: cue.action, target: 'target' in cue ? cue.target : 'fit' in cue ? [cue.fit].flat().join(', ') : undefined, t0: Math.round(t), t1: Math.round(end) })
    return end
  }

  const action = (cue: Exclude<Cue, { seq: Cue[] } | { par: Cue[] } | { wait: number }>, t: number, id: string, path: string): number => {
    const who = 'who' in cue ? cue.who : undefined
    A = who ? `cursor.${who}` : 'cursor'
    if (!actors.has(A)) { err('unknown-cursor', `no cursor "${who}": name it in the production's cursors`, path); return t }
    S = actors.get(A)!; cursor = S.pos
    switch (cue.action) {
      case 'sound': return t
      case 'reveal': {
        const node = target(cue.target, path)
        if (!node) return t
        const d = cue.duration ?? 520
        const gap = cue.stagger ?? 70
        // a score (or the direction's punctuation pauses) times and shapes each word; without one, an even stagger
        const scored = cue.by === 'word' && node.type === 'text' && node.graphemes && (node.score?.length || prosody.punctuation)
        const perf = scored ? perform(node.graphemes!, node.score, prosody, (code, msg) => err(code, `"${node.id}": ${msg}`, path)) : undefined
        const starts = perf && revealStarts(perf, t, gap, prosody)
        const parts = cue.by === 'word' ? splitWords(node) : [node]
        let end = t
        parts.forEach((p, i) => {
          const q = perf?.[wordOf.get(p.id) ?? -1]
          const at = q ? starts![wordOf.get(p.id)!] : t + i * gap
          const from = q?.enter ?? cue.from, dd = q?.stress ? d * 1.25 : d
          hits.push(at)
          write(p.id, 'opacity', { t0: at, t1: at + dd, to: q?.soften ? 0.72 : 1, ease: 'out' }, id, 0)
          if (q?.stress) { // arrives bigger and settles: a beat of weight on the word
            write(p.id, 'scale', { t0: at, t1: at + dd * 0.5, to: 1.08, ease: 'out' }, id, from === 'scale' ? 0.9 : 1)
            write(p.id, 'scale', { t0: at + dd * 0.5, t1: at + dd * 1.1, to: 1, ease: 'settle' }, id)
          } else if (from === 'scale') write(p.id, 'scale', { t0: at, t1: at + dd, to: 1, ease: 'settle' }, id, 0.94)
          if (from !== 'fade' && from !== 'scale') write(p.id, 'ty', { t0: at, t1: at + dd, to: 0, ease: 'settle' }, id, (cue.by === 'word' ? 0.35 * (p.font?.size ?? 16) : 16) * (q?.stress ? 1.8 : q?.soften ? 0.5 : 1))
          end = Math.max(end, at + dd * (q?.stress ? 1.1 : 1))
        })
        return perf ? end + (perf.at(-1)?.hold ?? 0) : t + (parts.length - 1) * gap + d
      }
      case 'hide': {
        const node = target(cue.target, path)
        if (!node) return t
        const d = cue.duration ?? 260
        write(node.id, 'opacity', { t0: t, t1: t + d, to: 0, ease: 'in' }, id)
        return t + d
      }
      case 'move': {
        const node = target(cue.target, path)
        return node ? move(center(node, t + (cue.duration ?? 700), path), t, id, cue.duration) : t // aim where it will be on arrival
      }
      case 'click': {
        const node = target(cue.target, path)
        if (!node) return t
        const at = move(center(node, t + 700, path), t, id, undefined, path) + 60
        const hold = cue.hold ?? 0
        hits.push(at)
        write(A, 'press', { t0: at, t1: at + 90, to: 1, ease: 'out' }, id)
        write(A, 'press', { t0: at + 90 + hold, t1: at + 220 + hold, to: 0, ease: 'out' }, id)
        write(node.id, 'scale', { t0: at, t1: at + 90, to: 0.97, ease: 'out' }, id)
        write(node.id, 'scale', { t0: at + 90 + hold, t1: at + 260 + hold, to: 1, ease: 'settle' }, id)
        if (cue.pulse ?? S.shape === 'touch') { // 0 → 1 drives a ring out from the hotspot (renderer), then rests at 0
          write(A, 'pulse', { t0: at, t1: at + 450, to: 1, ease: 'out' }, id)
          write(A, 'pulse', { t0: at + 450, t1: at + 450, to: 0, ease: 'step' }, id)
        }
        return at + 220 + hold
      }
      case 'type': {
        const node = target(cue.target, path)
        if (!node) return t
        if (node.type !== 'text') { err('type-target', `type needs a text node, "${node.id}" is ${node.type}`, path); return t }
        node.text = cue.text
        typed.set(node.id, cue.text)
        node.graphemes = graphemes(cue.text)
        node.advances = m.advances(node.graphemes, node.font ?? { size: 16 }).map(r3)
        const parent = node.id.slice(0, node.id.lastIndexOf('.'))
        const caret = nodes.get(`${parent}.caret`)
        const placeholder = nodes.get(`${parent}.placeholder`)
        let at = t
        const gs = node.graphemes, adv = node.advances, wrap = node.wrap
        // wrapped text: each time the typed text gains (or loses) a line, the scene relayouts so its container grows
        let shownLines = wrap ? Math.max(1, Math.round(geom(node, t).box.h / wrap.lineHeight)) : 1
        const score = cue.score ?? node.score
        const perf = score?.length || prosody.punctuation ? perform(gs, score, prosody, (code, msg) => err(code, `"${node.id}": ${msg}`, path)) : undefined
        for (const mk of score ?? []) for (const c of mk.cues) if (c === 'enter' || c === 'soften')
          diagnostics.push({ level: 'warning', code: 'score-ignored', message: `"${node.id}": "${c}" has no effect on typing`, path })
        const spans = wordSpans(gs)
        gs.forEach((_, i) => {
          const base = (cue.interval ?? 55) * (0.6 + 0.8 * random())
          at += perf ? typingDelay(perf, spans, i, base, prosody) : base
          write(node.id, 'chars', { t0: at, t1: at, to: i + 1, ease: 'step' }, id, 0)
          if (gs[i].trim()) hits.push(at)
          let cx = adv[i + 1], cy = 0
          if (wrap) {
            const lines = breakLines(gs.slice(0, i + 1), adv, wrap.width), [s0] = lines.at(-1)!
            cx = adv[i + 1] - adv[s0] + alignOffset(wrap.align, node.box.w, adv[i + 1] - adv[s0]); cy = (lines.length - 1) * wrap.lineHeight
            if (lines.length !== shownLines) {
              shownLines = lines.length
              typed.set(node.id, gs.slice(0, i + 1).join(''))
              relayout(at, 180, id, path, `typing into "${node.id}"`)
            }
            if (caret) write(caret.id, 'ty', { t0: at, t1: at, to: r3(cy), ease: 'step' }, id)
          }
          if (caret) write(caret.id, 'tx', { t0: at, t1: at, to: r3(cx), ease: 'step' }, id)
          if (placeholder && i === 0) write(placeholder.id, 'opacity', { t0: at, t1: at, to: 0, ease: 'step' }, id)
        })
        typed.set(node.id, cue.text)
        return at + (perf?.at(-1)?.hold ?? 0) // a hold on the last word: the pause before whatever comes next (send)
      }
      case 'state': {
        const node = target(cue.target, path)
        if (!node) return t
        const states = node.states ?? {}
        const d = cue.duration ?? 200
        if (cue.state !== 'default' && !states[cue.state]) {
          err('missing-state', `"${node.id}" has no state "${cue.state}" (has: ${Object.keys(states).join(', ') || 'none'})`, path)
          return t
        }
        for (const [part, o] of Object.entries(states[cue.state] ?? {})) if (o.anchor && [o.width, o.height].every((v) => typeof v !== 'number')) err('set-anchor', `state "${cue.state}" of "${node.id}"${part && ` (${part})`}: anchor needs a numeric width or height`, path)
        // paint: tween each overridden paint prop to the state's value (or back to base for 'default')
        const paint = (o: StateOverride) => Object.fromEntries(PAINT_PROPS.filter((k) => k in o).map((k) => [k, o[k] as Value]))
        const parts = cue.state === 'default'
          ? Object.values(states).flatMap((st) => Object.entries(st).map(([part, o]) => [part, Object.fromEntries(Object.keys(paint(o)).map((k) => [k, baseOf(part ? `${node.id}.${part}` : node.id, k)]))] as const))
          : Object.entries(states[cue.state]).map(([part, o]) => [part, paint(o)] as const)
        for (const [part, props] of parts) {
          const pid = part ? `${node.id}.${part}` : node.id
          if (!target(pid, path)) continue
          for (const [prop, to] of Object.entries(props)) write(pid, prop, { t0: t, t1: t + d, to, ease: 'out' }, id)
        }
        // layout: relayout with the new active states; interpolate every box that moved
        if (cue.state === 'default') active.delete(node.id)
        else active.set(node.id, cue.state)
        return Math.max(t + d, relayout(t, cue.duration ?? 650, id, path, `state "${cue.state}"`).end)
      }
      case 'morph': {
        const a = target(cue.target, path), b = target(cue.to, path)
        if (!a || !b) return t
        const keyed = (n: Resolved): boolean => n.key !== undefined || n.children.some(keyed)
        const t1 = (keyed(a) && keyed(b) ? keyedMorph : morph)(a, b, t, cue.duration ?? 900, cue.ease ?? motion, id, path)
        morphs.push({ a, b, sa: subtree(a), cue: id, t0: t, t1 })
        return t1
      }
      case 'hold': {
        const node = target(cue.target, path)
        if (!node) return t
        const [ax, ay] = center(node, t, path), [bx, by] = center(node, t + cue.duration, path)
        holds.push({ id: node.id, t0: t, t1: t + cue.duration, ...(who && { cursor: A }) })
        cursor[0] += bx - ax, cursor[1] += by - ay // where the cursor is let go, for the moves after it
        write(A, 'x', { t0: t + cue.duration, t1: t + cue.duration, to: r3(cursor[0]), ease: 'step' }, id)
        write(A, 'y', { t0: t + cue.duration, t1: t + cue.duration, to: r3(cursor[1]), ease: 'step' }, id)
        return t + cue.duration
      }
      case 'drag': {
        // press on `target`, carry it to `to` (morphing into it when carry is set), release
        const a = target(cue.target, path), b = target(cue.to, path)
        if (!a || !b) return t
        const at = move(center(a, t, path), t, id, undefined, path) + 60
        write(A, 'press', { t0: at, t1: at + 90, to: 1, ease: 'out' }, id)
        const d = cue.duration ?? 1100
        const ease = motion
        const land = cue.carry ? morph(a, b, at + 90, d, ease, id, path) : at + 90 + d
        if (cue.carry) morphs.push({ a, b, sa: subtree(a), cue: id, t0: at + 90, t1: land })
        const [tx, ty] = center(b, land, path)
        write(A, 'x', { t0: at + 90, t1: land, to: tx, ease }, id)
        write(A, 'y', { t0: at + 90, t1: land, to: ty, ease }, id)
        cursor[0] = tx, cursor[1] = ty
        write(A, 'press', { t0: land, t1: land + 130, to: 0, ease: 'out' }, id)
        return land + 130
      }
      case 'set': {
        // 'camera' (cx, cy, zoom, yaw, pitch) and 'cursor' are actors, not nodes: set drives them directly
        const isActor = cue.target === 'camera' || cue.target === 'cursor' || actors.has(cue.target)
        const node = isActor ? { id: cue.target } : target(cue.target, path)
        if (!node) return t
        const d = cue.duration ?? 0
        if (node.id === 'camera') follow = undefined // a hand-driven camera stops tracking the last fit
        const prop = isActor ? cue.prop : SET_ALIAS[cue.prop] ?? cue.prop
        const known = node.id === 'camera' ? CAMERA_PROPS : isActor ? CURSOR_PROPS : NODE_PROPS
        if (!known.includes(prop)) { err('set-prop', `set: "${cue.prop}" is not an animatable property of ${node.id === 'camera' || node.id === 'cursor' ? node.id : 'a node'}; one of ${known.join(', ')}`, path); return t + d }
        const sizeBefore = cue.anchor ? written(node.id, prop, t) : undefined
        const s = write(node.id, prop, { t0: t, t1: t + d, to: cue.to, ease: d ? cue.ease ?? 'inOut' : 'step' }, id)
        if (cue.interrupt) interrupts.add(s)
        if (cue.anchor === 'center') { // the edge moves by half of what the size gains, on the same clock and ease
          if ((prop !== 'bw' && prop !== 'bh') || typeof cue.to !== 'number') { err('set-anchor', `set: anchor goes with width or height, not "${cue.prop}"`, path); return t + d }
          const nd = node as Resolved, edge = prop === 'bw' ? 'bx' : 'by', g = geom(nd, t).box, size = sizeBefore ?? g[BOX[prop]]
          const e = write(nd.id, edge, { t0: t, t1: t + d, to: (written(nd.id, edge, t) ?? g[BOX[edge]]) + (size - cue.to) / 2, ease: s.ease }, id)
          if (cue.interrupt) interrupts.add(e)
        }
        return t + d
      }
      case 'cursor': {
        if (cue.shape) S.shape = cue.shape
        if (cue.shape) write(A, 'shape', { t0: t, t1: t, to: cue.shape, ease: 'step' }, id)
        if (cue.visible === undefined) return t
        const d = cue.duration ?? 250
        S.shown = cue.visible
        write(A, 'opacity', { t0: t, t1: t + d, to: cue.visible ? 1 : 0, ease: d ? 'inOut' : 'step' }, id, A === 'cursor' ? 1 : 0)
        return t + d
      }
      case 'draw': {
        // press at the top-left corner, then the box grows under the cursor to its laid-out size
        const node = target(cue.target, path)
        if (!node) return t
        const B = geom(node, t).box
        const at = move([B.x, B.y], t, id, undefined, path) + 60
        const d = cue.duration ?? 900
        write(A, 'press', { t0: at, t1: at + 90, to: 1, ease: 'out' }, id)
        write(node.id, 'opacity', { t0: at, t1: at, to: node.opacity ?? 1, ease: 'step' }, id, 0)
        for (const p of ['bw', 'bh']) write(node.id, p, { t0: at, t1: at, to: 0, ease: 'step' }, id)
        // x and y on different curves (a hand's arc); box corner and cursor share each curve, so they stay locked
        write(node.id, 'bw', { t0: at + 1, t1: at + 1 + d, to: B.w, ease: motion }, id)
        write(node.id, 'bh', { t0: at + 1, t1: at + 1 + d, to: B.h, ease: CURSOR_ARC }, id)
        write(A, 'x', { t0: at + 1, t1: at + 1 + d, to: B.x + B.w, ease: motion }, id)
        write(A, 'y', { t0: at + 1, t1: at + 1 + d, to: B.y + B.h, ease: CURSOR_ARC }, id)
        cursor[0] = B.x + B.w, cursor[1] = B.y + B.h
        write(A, 'press', { t0: at + 1 + d, t1: at + 131 + d, to: 0, ease: 'out' }, id)
        return at + 131 + d
      }
      case 'round': {
        // grab the radius handle and pull it in: the cursor stays on the handle (sampled, since the handle's
        // position is not linear in the radius)
        const node = target(cue.target, path)
        if (!node) return t
        const B = geom(node, t).box
        const r0 = Number(sample(tracks[`${node.id}:radius`] ?? { base: node.radius ?? 0, segments: [] }, t))
        const hp = (r: number) => { const o = radiusHandle(B.w, B.h, r); return [B.x + o, B.y + o] }
        const at = move(hp(r0), t, id, undefined, path) + 60
        const d = cue.duration ?? 800
        write(A, 'press', { t0: at, t1: at + 90, to: 1, ease: 'out' }, id)
        write(node.id, 'radius', { t0: at + 90, t1: at + 90 + d, to: cue.to, ease: motion }, id)
        const steps = Math.ceil(d / 16)
        for (let i = 1; i <= steps; i++) {
          const [x, y] = hp(r0 + (cue.to - r0) * easeAt(motion, i / steps))
          write(A, 'x', { t0: at + 90 + (d * (i - 1)) / steps, t1: at + 90 + (d * i) / steps, to: x, ease: 'linear' }, id)
          write(A, 'y', { t0: at + 90 + (d * (i - 1)) / steps, t1: at + 90 + (d * i) / steps, to: y, ease: 'linear' }, id)
        }
        ;[cursor[0], cursor[1]] = hp(cue.to)
        write(A, 'press', { t0: at + 90 + d, t1: at + 220 + d, to: 0, ease: 'out' }, id)
        return at + 220 + d
      }
      case 'camera': {
        const d = cue.duration ?? 1100
        // orbit (WebGL depth): yaw/pitch alongside a fit, on their own, or back to 0 on reset (if ever orbited)
        const orbit = { yaw: cue.yaw ?? (cue.reset && tracks['camera:yaw'] ? 0 : undefined), pitch: cue.pitch ?? (cue.reset && tracks['camera:pitch'] ? 0 : undefined) }
        for (const [prop, to] of Object.entries(orbit)) if (to !== undefined) write('camera', prop, { t0: t, t1: t + d, to, ease: cue.ease ?? motion }, id)
        if (!cue.fit && !cue.reset) return t + d
        const aim = (nodes: Resolved[]) => { const seg = write('camera', 'z', { t0: t, t1: t + d, to: 0, ease: cue.ease ?? motion }, id); cameraFit.add(seg); aims.push({ seg, nodes }) }
        if (tracks['camera:z'] && !cue.raised) aim([]) // aim at the page again
        let view = { cx: W / 2, cy: H / 2, zoom: 1 }
        follow = undefined
        if (cue.fit) {
          const ids = [cue.fit].flat()
          const targets = ids.map((x) => target(x, path))
          if (!targets.length || targets.some((x) => !x)) return t
          fits.push({ nodes: targets as Resolved[], t, d, path }) // hidden-target check once every reveal is compiled
          const areaNode = typeof cue.area === 'string' ? target(cue.area, path) : undefined
          if (typeof cue.area === 'string' && !areaNode) return t
          const ab = areaNode && geom(areaNode, t).box
          follow = { cover: cue.cover, nodes: targets as Resolved[], pad: cue.pad ?? 48, maxZoom: cue.maxZoom ?? (cue.cover ? 100 : 2), area: ab ? [ab.x, ab.y, ab.w, ab.h] : cue.area as Follow['area'] }
          if (cue.raised) aim(targets as Resolved[])
          view = framing(follow, (n) => geom(n, t + d)) // frame where the targets will be when the move lands
        }
        for (const [prop, to] of Object.entries(view)) cameraFit.add(write('camera', prop, { t0: t, t1: t + d, to, ease: cue.ease ?? motion }, id))
        return t + d
      }
    }
  }

  for (const nd of [...nodes.values()]) if (nd.chrome) { const of = target(nd.chrome.of, `chrome ${nd.id}`); if (of) nd.chrome = { ...nd.chrome, of: of.id } }
  let end = run(script, 0, 'script')

  // A camera fit may land on something being revealed during or just after the move (the reveal is often
  // compiled after the fit): warn only when the target is still hidden then and stays hidden past REVEAL_GRACE.
  const REVEAL_GRACE = 1000
  for (const f of fits) for (const node of f.nodes) {
    const land = f.t + f.d
    if (!geom(node, land).hidden) continue
    if (epochs.some((e) => e.t > f.t && e.t <= land + REVEAL_GRACE && e.boxes.get(node.id)?.hidden === false)) continue
    center(node, land, f.path)
  }

  // a raised aim: the height its targets are at when the move lands (a part rides its nearest layer)
  // ponytail: one height per move; a target still rising after the landing isn't followed (set 'camera' 'z' alongside it)
  const heightAt = (nd: Resolved | undefined, t: number): number => { for (let p = nd; p; p = parent.get(p.id)) if (p.z !== undefined || tracks[`${p.id}:z`]) return written(p.id, 'z', t) ?? p.z!; return 0 }
  for (const { seg, nodes: ns } of aims) seg.to = r3(Math.max(0, ...ns.map((nd) => heightAt(nd, seg.t1))))

  // During a morph the destination is what's drawn, so a cue aimed at the source (or a part of it) while it runs shows
  // little or nothing: say so, and name the node to aim at.
  const isMorph = new Set(morphs.map((mo) => mo.cue)) // (a morph back into it is not a mistake)
  const cueOf = new Map(cues.map((q) => [q.id, q])) // (nor is a click just before it, still springing back)
  for (const mo of morphs) {
    const seen = new Set<string>()
    for (const [key, tr] of Object.entries(tracks)) {
      const nid = key.slice(0, key.lastIndexOf(':'))
      if (!mo.sa.has(nid) && !mo.sa.has(nid.slice(0, nid.lastIndexOf('.')))) continue // (a word or letter split off a text part counts)
      const laidOut = /:(vis|b[xywh])$/.test(key) // a state's relayout, not something aimed at the node (unless it was `set`)
      for (const s of tr.segments) {
        if (laidOut && cueOf.get(s.cue)?.action !== 'set') continue
        const by = aimed.get(s.cue)
        if (isMorph.has(s.cue) || seen.has(s.cue) || cueOf.get(s.cue)!.t0 < Math.round(mo.t0) || s.t0 >= Math.round(mo.t1) || !by || ![...by.ids].some((i) => mo.sa.has(i) || i === nid)) continue
        seen.add(s.cue)
        diagnostics.push({ level: 'warning', code: 'morph-source', message: `"${nid}" is animated at ${s.t0} ms while "${mo.a.id}" is morphing into "${mo.b.id}" (${Math.round(mo.t0)}–${Math.round(mo.t1)} ms): the morph draws "${mo.b.id}", so aim the cue there`, path: by.path })
      }
    }
  }

  // Tempo: one uniform time scale over everything the script produced (same as scaling every duration,
  // wait, stagger and typing interval), so pacing changes without touching choreography.
  const k = dir?.tempo ?? 1
  if (k !== 1) {
    for (const tr of Object.values(tracks)) for (const s of tr.segments) { s.t0 = r3(s.t0 * k); s.t1 = r3(s.t1 * k) }
    for (const c of cues) { c.t0 = Math.round(c.t0 * k); c.t1 = Math.round(c.t1 * k) }
    for (const e of audio) e.t = r3(e.t * k)
    end *= k
  }

  // Finalize: sort, reject overlapping writes, and fill each segment's `from` with the value before it.
  for (const [key, tr] of Object.entries(tracks)) {
    // stable: segments starting together keep compile order, so the later write takes over
    const handsOff = (prev: Segment, s: Segment) => (interrupts.has(s) && s.t0 > prev.t0) || (retargets.has(s) && (retargets.has(prev) || cameraFit.has(prev))) || (cameraFit.has(s) && (tracking.has(prev) || (cameraFit.has(prev) && s.t0 > prev.t0))) // a later camera cue may take over a camera move still running, from wherever it is
    tr.segments.sort((a, b) => a.t0 - b.t0 || (handsOff(a, b) || handsOff(b, a) ? 0 : a.t1 - b.t1))
    tr.segments.forEach((s, i) => {
      const prev = tr.segments[i - 1]
      const overlaps = prev && (s.t0 < prev.t1 || (s.t0 === prev.t0 && s.t1 === prev.t1))
      if (overlaps && handsOff(prev, s)) {
        const before = { base: tr.base, segments: tr.segments.slice(0, i) }, a = sample(before, s.t0), b = sample(before, s.t0 - 8)
        s.from = a
        if (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) > 1e-6) s.v0 = r3((a - b) / 8 * 1000) / 1000
        handed.push([key, s])
        return
      }
      if (overlaps) err('conflict', `${key} is written by cue ${prev.cue} (${prev.t0}–${prev.t1} ms) and cue ${s.cue} (${s.t0}–${s.t1} ms)`, key)
      s.from = prev ? prev.to : tr.base
    })
  }

  // a camera hand-off starts from what was on screen: the camera's zoom and pan are drawn together (geometric zoom,
  // see timeline.ts), not as their raw tracks, so take the value and speed from evaluate() of the moves before it
  for (const [key, s] of handed.filter(([k]) => k.startsWith('camera:')).sort((a, b) => a[1].t0 - b[1].t0)) {
    const view = { tracks: Object.fromEntries(Object.entries(tracks).filter(([k]) => k.startsWith('camera:')).map(([k, tr]) => [k, { ...tr, segments: tr.segments.filter((x) => x.t0 < s.t0) }])), duration: Infinity, cues: [] } as unknown as Compiled
    const a = evaluate(view, s.t0).values[key] as number, b = evaluate(view, s.t0 - 8).values[key] as number
    s.from = a
    s.v0 = Math.abs(a - b) > 1e-6 ? r3((a - b) / 8 * 1000) / 1000 : undefined
  }

  // a held cursor is let go where the node took it: patch the release (and the move after it) now that every track is known
  for (const h of holds) {
    const xy = held({ tracks, scene, cursor: { start, named } }, h)
    ;(['x', 'y'] as const).forEach((k, i) => {
      const segs = tracks[`${h.cursor ?? 'cursor'}:${k}`].segments, j = segs.findIndex((s) => s.t0 === h.t1 && s.t1 === h.t1 && s.ease === 'step')
      segs[j].to = r3(xy[i])
      if (segs[j + 1] && !segs[j + 1].v0) segs[j + 1].from = segs[j].to
    })
  }

  let duration = Math.round(end + (src.tail ?? 1200))
  // Seamless loop: after the tail, every value that moved eases back to its value at 0, so the frame at
  // `duration` is frame 0. A value that can't be eased (text, 'none' paint) snaps back at the end: reported.
  const loop = src.loop ?? dir?.loop
  if (loop) {
    const t0 = duration, d = LOOP_RETURN
    for (const [key, tr] of Object.entries(tracks)) {
      const a = sample(tr, 0), b = tr.segments.length ? tr.segments[tr.segments.length - 1].to : tr.base
      if (a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-3)) continue
      const eases = (typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string' && HEX.test(a) && HEX.test(b))
      if (!eases) diagnostics.push({ level: 'warning', code: 'loop-seam', message: `${key} can't ease from ${JSON.stringify(b)} back to ${JSON.stringify(a)}: it snaps at the loop point`, path: key })
      tr.segments.push({ t0, t1: t0 + d, from: b, to: a, ease: eases ? 'inOut' : 'step', cue: 'loop' })
    }
    duration = t0 + d
  }
  const images = [...new Set([...nodes.values()].flatMap((n) => (n.type === 'image' && n.src && IMAGE_SRC.test(n.src) ? [n.src] : [])))]
  for (const im of images) if (!existsSync(resolve(opts.baseDir, im))) diagnostics.push({ level: 'warning', code: 'missing-image', message: `image "${im}" not found in ${opts.baseDir}`, path: im })
  return {
    version: 1, size: src.size, fps: src.fps, duration, background: src.background, fonts: src.fonts, ...(images.length && { images }), ...(opts.layout && { layout: opts.layout }), ...(dir && { direction: dir }), ...(loop && { loop: true as const }),
    poster: src.poster ?? Math.round(end), scene, ...(holds.length && { holds }), cursor: { start, ...(named && { named }) }, tracks, cues, diagnostics,
    ...(audio.length && { audio: audio.sort((a, b) => a.t - b.t) }),
  }
}

export function assertValid(c: Compiled) {
  if (c.diagnostics.some((d) => d.level === 'error')) throw new CompileError(c.diagnostics)
  return c
}
