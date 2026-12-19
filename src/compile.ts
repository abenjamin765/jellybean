// Source → Compiled. Resolves layout and named targets, then expands every semantic cue into
// explicit property-track segments. After this step there is no "click" or "type", only numbers.
import { index, layout } from './layout'
import { createMeasurer, graphemes, type Measurer } from './text'
import type { Compiled, Cue, CueInfo, Diagnostic, Ease, Resolved, Segment, Source, Track, Value } from './model'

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
const CURSOR_ARC: Ease = [0.5, 0, 0.25, 1] // y eases differently from x → a shallow, hand-like arc

export interface CompileOptions { baseDir: string; measurer?: Measurer }

export function compile(src: Source, opts: CompileOptions): Compiled {
  const diagnostics: Diagnostic[] = []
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
    if (id === 'camera') return prop === 'zoom' ? 1 : prop === 'cx' ? W / 2 : H / 2
    if (id === 'cursor') return prop === 'x' ? start[0] : prop === 'y' ? start[1] : prop === 'opacity' ? 1 : 0
    const n = nodes.get(id)!
    if (prop === 'opacity') return n.opacity ?? 1
    if (prop === 'scale') return 1
    if (prop === 'chars') return n.graphemes?.length ?? 0
    if (prop === 'fill') return n.fill ?? 'none'
    if (prop === 'stroke') return n.stroke ?? 'none'
    return 0 // tx, ty
  }
  /** Append a segment. `base` overrides the track's resting value if this cue creates the track. */
  const write = (id: string, prop: string, seg: Omit<Segment, 'cue'>, cue: string, base?: Value) => {
    const key = `${id}:${prop}`
    const tr = (tracks[key] ??= { base: base ?? baseOf(id, prop), segments: [] })
    tr.segments.push({ ...seg, t0: Math.round(seg.t0), t1: Math.round(seg.t1), to: typeof seg.to === 'number' ? r3(seg.to) : seg.to, cue })
  }

  const start: [number, number] = [W * 0.82, H * 0.86]
  const cursor: [number, number] = [...start]
  let n = 0

  // Targets resolve by exact id, else by a unique id suffix, so a prop's refs keep working
  // wherever the prop is nested.
  const target = (id: string, path: string): Resolved | undefined => {
    const exact = nodes.get(id)
    if (exact) return exact
    const hits = [...nodes.keys()].filter((k) => k.endsWith(`.${id}`))
    if (hits.length === 1) return nodes.get(hits[0])
    if (hits.length > 1) err('ambiguous-target', `"${id}" matches ${hits.join(', ')}`, path)
    else err('missing-target', `no node "${id}"; known: ${[...nodes.keys()].filter((k) => k.includes(id.split('.')[0])).slice(0, 8).join(', ') || '(none similar)'}`, path)
    return undefined
  }
  const center = (node: Resolved) => [node.box.x + node.box.w / 2, node.box.y + node.box.h / 2]

  const move = (to: number[], t: number, id: string, duration?: number) => {
    const dist = Math.hypot(to[0] - cursor[0], to[1] - cursor[1])
    if (dist < 1) return t
    const d = duration ?? Math.min(1100, Math.max(450, 350 + dist * 0.6))
    write('cursor', 'x', { t0: t, t1: t + d, to: to[0], ease: 'house' }, id)
    write('cursor', 'y', { t0: t, t1: t + d, to: to[1], ease: CURSOR_ARC }, id)
    cursor[0] = to[0], cursor[1] = to[1]
    return t + d
  }

  /** Split a text node into per-word text children so each word can carry its own tracks. */
  const splitWords = (node: Resolved) => {
    if (node.type !== 'text' || !node.graphemes) return node.children
    const gs = node.graphemes, adv = node.advances!
    const words: Resolved[] = []
    let i = 0
    while (i < gs.length) {
      if (gs[i] === ' ') { i++; continue }
      let j = i
      while (j < gs.length && gs[j] !== ' ') j++
      const wg = gs.slice(i, j)
      const w: Resolved = {
        id: `${node.id}.w${words.length}`, type: 'text', text: wg.join(''), font: node.font, fill: node.fill,
        box: { x: node.box.x + adv[i], y: node.box.y, w: adv[j] - adv[i], h: node.box.h }, baseline: node.baseline,
        graphemes: wg, advances: adv.slice(i, j + 1).map((a) => r3(a - adv[i])), children: [],
      }
      words.push(w)
      nodes.set(w.id, w)
      i = j
    }
    Object.assign(node, { type: 'group', text: undefined, graphemes: undefined, advances: undefined, children: words })
    return words
  }

  const run = (cue: Cue, t: number, path: string): number => {
    if ('seq' in cue) return cue.seq.reduce((at, c, i) => run(c, at, `${path}.seq[${i}]`), t)
    if ('par' in cue) return Math.max(t, ...cue.par.map((c, i) => run(c, t + i * (cue.stagger ?? 0), `${path}.par[${i}]`)))
    if ('wait' in cue) return t + cue.wait
    const id = `c${n++}`
    const end = action(cue, t, id, path)
    cues.push({ id, action: cue.action, target: 'target' in cue ? cue.target : 'fit' in cue ? cue.fit : undefined, t0: Math.round(t), t1: Math.round(end) })
    return end
  }

  const action = (cue: Exclude<Cue, { seq: Cue[] } | { par: Cue[] } | { wait: number }>, t: number, id: string, path: string): number => {
    switch (cue.action) {
      case 'reveal': {
        const node = target(cue.target, path)
        if (!node) return t
        const d = cue.duration ?? 520
        const parts = cue.by === 'word' ? splitWords(node) : [node]
        const gap = cue.stagger ?? 70
        parts.forEach((p, i) => {
          const at = t + i * gap
          write(p.id, 'opacity', { t0: at, t1: at + d, to: 1, ease: 'out' }, id, 0)
          if (cue.from === 'scale') write(p.id, 'scale', { t0: at, t1: at + d, to: 1, ease: 'settle' }, id, 0.94)
          else if (cue.from !== 'fade') write(p.id, 'ty', { t0: at, t1: at + d, to: 0, ease: 'settle' }, id, cue.by === 'word' ? 0.35 * (p.font?.size ?? 16) : 16)
        })
        return t + (parts.length - 1) * gap + d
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
        return node ? move(center(node), t, id, cue.duration) : t
      }
      case 'click': {
        const node = target(cue.target, path)
        if (!node) return t
        const at = move(center(node), t, id) + 60
        write('cursor', 'press', { t0: at, t1: at + 90, to: 1, ease: 'out' }, id)
        write('cursor', 'press', { t0: at + 90, t1: at + 220, to: 0, ease: 'out' }, id)
        write(node.id, 'scale', { t0: at, t1: at + 90, to: 0.97, ease: 'out' }, id)
        write(node.id, 'scale', { t0: at + 90, t1: at + 260, to: 1, ease: 'settle' }, id)
        return at + 220
      }
      case 'type': {
        const node = target(cue.target, path)
        if (!node) return t
        if (node.type !== 'text') { err('type-target', `type needs a text node, "${node.id}" is ${node.type}`, path); return t }
        node.text = cue.text
        node.graphemes = graphemes(cue.text)
        node.advances = m.advances(node.graphemes, node.font ?? { size: 16 }).map(r3)
        const parent = node.id.slice(0, node.id.lastIndexOf('.'))
        const caret = nodes.get(`${parent}.caret`)
        const placeholder = nodes.get(`${parent}.placeholder`)
        let at = t
        node.graphemes.forEach((_, i) => {
          at += (cue.interval ?? 55) * (0.6 + 0.8 * random())
          write(node.id, 'chars', { t0: at, t1: at, to: i + 1, ease: 'step' }, id, 0)
          if (caret) write(caret.id, 'tx', { t0: at, t1: at, to: node.advances![i + 1], ease: 'step' }, id)
          if (placeholder && i === 0) write(placeholder.id, 'opacity', { t0: at, t1: at, to: 0, ease: 'step' }, id)
        })
        return at
      }
      case 'state': {
        const node = target(cue.target, path)
        if (!node) return t
        const states = node.states ?? {}
        const d = cue.duration ?? 200
        const apply = (part: string, props: Record<string, Value | undefined>) => {
          const pid = part ? `${node.id}.${part}` : node.id
          if (!target(pid, path)) return
          for (const [prop, to] of Object.entries(props)) if (to !== undefined) write(pid, prop, { t0: t, t1: t + d, to, ease: 'out' }, id)
        }
        if (cue.state === 'default') {
          for (const parts of Object.values(states))
            for (const [part, props] of Object.entries(parts)) apply(part, Object.fromEntries(Object.keys(props).map((k) => [k, baseOf(part ? `${node.id}.${part}` : node.id, k)])))
        } else if (!states[cue.state]) err('missing-state', `"${node.id}" has no state "${cue.state}" (has: ${Object.keys(states).join(', ') || 'none'})`, path)
        else for (const [part, props] of Object.entries(states[cue.state])) apply(part, props)
        return t + d
      }
      case 'set': {
        const node = target(cue.target, path)
        if (!node) return t
        const d = cue.duration ?? 0
        write(node.id, cue.prop, { t0: t, t1: t + d, to: cue.to, ease: d ? cue.ease ?? 'inOut' : 'step' }, id)
        return t + d
      }
      case 'camera': {
        const d = cue.duration ?? 1100
        let cx = W / 2, cy = H / 2, zoom = 1
        if (cue.fit) {
          const node = target(cue.fit, path)
          if (!node) return t
          const pad = cue.pad ?? 48
          ;[cx, cy] = center(node)
          zoom = Math.min(cue.maxZoom ?? 2, W / (node.box.w + pad * 2), H / (node.box.h + pad * 2))
        }
        for (const [prop, to] of [['cx', cx], ['cy', cy], ['zoom', zoom]] as const) write('camera', prop, { t0: t, t1: t + d, to, ease: cue.ease ?? 'house' }, id)
        return t + d
      }
    }
  }

  const end = run(src.script, 0, 'script')

  // Finalize: sort, reject overlapping writes, and fill each segment's `from` with the value before it.
  for (const [key, tr] of Object.entries(tracks)) {
    tr.segments.sort((a, b) => a.t0 - b.t0 || a.t1 - b.t1)
    tr.segments.forEach((s, i) => {
      const prev = tr.segments[i - 1]
      if (prev && (s.t0 < prev.t1 || (s.t0 === prev.t0 && s.t1 === prev.t1)))
        err('conflict', `${key} is written by cue ${prev.cue} (${prev.t0}–${prev.t1} ms) and cue ${s.cue} (${s.t0}–${s.t1} ms)`, key)
      s.from = prev ? prev.to : tr.base
    })
  }

  const duration = Math.round(end + (src.tail ?? 1200))
  return {
    version: 1, size: src.size, fps: src.fps, duration, background: src.background, fonts: src.fonts,
    poster: src.poster ?? Math.round(end), scene, cursor: { start }, tracks, cues, diagnostics,
  }
}

export function assertValid(c: Compiled) {
  if (c.diagnostics.some((d) => d.level === 'error')) throw new CompileError(c.diagnostics)
  return c
}
