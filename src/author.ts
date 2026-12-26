// The authoring surface: small functions that build plain JSON (Node, Cue, Source).
// Nothing here animates; it only describes intent for compile().
import { THEME, type Theme } from './theme'
import type { CursorShape, Cue, Sound, Ease, Font, Node, Pad, ScoreMark, Source, Value } from './model'

/** A placed prop: its node plus refs to its named parts. */
export interface Ref { id: string; node: Node; part(name: string): string }
type Targetish = string | Ref
const tid = (t: Targetish) => (typeof t === 'string' ? t : t.id)
const asNode = (c: Node | Ref) => ('node' in c ? c.node : c)

export function ref(node: Node & { id: string }): Ref {
  return { id: node.id, node, part: (name) => `${node.id}.${name}` }
}

// ---- scene nodes
type Common = Omit<Node, 'type' | 'children' | 'layout'>
export const group = (o: Common, ...children: (Node | Ref)[]): Node => ({ type: 'group', ...o, children: children.map(asNode) })
export const rect = (o: Common, ...children: (Node | Ref)[]): Node => ({ type: 'rect', ...o, children: children.map(asNode) })
export const text = (o: Common & { text: string; font: Node['font'] }): Node => ({ type: 'text', ...o })
export const path = (o: Common & { d: string }): Node => ({ type: 'path', ...o })
/** A bundled image (png/jpg) in a box of its own size. `fit`: cover (default), contain, fill; `radius` rounds or circles it. */
export const image = (o: Common & { src: string; width: number; height: number; fit?: 'cover' | 'contain' | 'fill' }): Node => ({ type: 'image', ...o })
type StackOpts = Common & { gap?: number; pad?: Pad; align?: 'start' | 'center' | 'end'; justify?: 'start' | 'center' | 'end'; kind?: 'group' | 'rect' }
const stack = (dir: 'row' | 'column') => ({ gap, pad, align, justify, kind = 'group', ...o }: StackOpts, ...children: (Node | Ref)[]): Node =>
  ({ type: kind, ...o, layout: { dir, gap, pad, align, justify }, children: children.map(asNode) })
export const column = stack('column')
export const row = stack('row')

// ---- choreography
export const sequence = (...seq: Cue[]): Cue => ({ seq })
export const parallel = (...par: Cue[]): Cue => ({ par })
export const stagger = (gap: number, cues: Cue[]): Cue => ({ par: cues, stagger: gap })
export const wait = (ms: number): Cue => ({ wait: ms })
/** Start cues at `ms` from the start of the enclosing block; the cues run together (in parallel), like a cue sheet. */
export const at = (ms: number, ...cues: Cue[]): Cue => ({ seq: [{ wait: ms }, cues.length === 1 ? cues[0] : { par: cues }] })
/**
 * A beat grid shared by picture and sound: `const b = grid(100)`, then `b(4.5)` is the time (ms) of beat 4½. Beats count
 * from 0 and may be fractions; every time is worked out from beat 0, so long runs don't drift. Use the same grid for cues
 * and `sound`s and they land together.
 * - `b.at(4, ...cues)`: start cues on a beat. `b.bar(2, 1)`: the time of bar 2, beat 1 (both from 0).
 * - `b.len(1.5)`: a duration in beats. It never runs past the beat it leads to, so back-to-back moves don't collide.
 * - `b.every(4, 16, 0.5, (beat, k) => cue)`: a cue on every half beat from 4 up to, not including, 16.
 */
export const grid = (bpm: number, o: { perBar?: number; from?: number } = {}) => {
  if (!(bpm > 0)) throw new Error(`grid: bpm must be positive, got ${bpm}`)
  const beat = 60000 / bpm, ms = (n: number) => Math.round((o.from ?? 0) + n * beat)
  return Object.assign(ms, {
    len: (n: number) => Math.floor(n * beat + 1e-6),
    bar: (n: number, b = 0) => ms(n * (o.perBar ?? 4) + b),
    at: (n: number, ...cues: Cue[]): Cue => at(ms(n), ...cues),
    every: (from: number, to: number, step: number, cue: (beat: number, k: number) => Cue): Cue => {
      if (!(step > 0)) throw new Error(`grid.every: step must be positive, got ${step}`)
      return parallel(...Array.from({ length: Math.max(0, Math.ceil((to - from) / step - 1e-6)) }, (_, k) => at(ms(from + k * step), cue(from + k * step, k))))
    },
  })
}
/** A sound at this point of the script (takes no time). */
export const sound = (s: Sound | Sound[]): Cue => ({ action: 'sound', sound: s })
/** The same cue, sounding at its moments of impact: a click's press, each typed key, each revealed word, else its start.
 *  A sequence or parallel sounds once, at its start. */
export const withSound = (cue: Cue, s: Sound | Sound[]): Cue => ('action' in cue ? { ...cue, sound: s } : { par: [sound(s), cue] })
/** A rhythm: one step per character of `pattern` ('x' sounds, anything else rests), `step` ms apart. Takes pattern.length × step. */
export const beat = (step: number, pattern: string, s: Sound | Sound[]): Cue =>
  ({ par: [...pattern].map((ch, i) => (ch === 'x' ? { seq: [wait(i * step), sound(s)] } : wait(0))).concat(wait(pattern.length * step)) })
export const reveal = (t: Targetish, o: { by?: 'node' | 'word'; from?: 'below' | 'fade' | 'scale'; duration?: number; stagger?: number } = {}): Cue => ({ action: 'reveal', target: tid(t), ...o })
export const hide = (t: Targetish, o: { duration?: number } = {}): Cue => ({ action: 'hide', target: tid(t), ...o })
export const type = (t: Targetish, text: string, o: { interval?: number; score?: ScoreMark[] } = {}): Cue => ({ action: 'type', target: tid(t), text, ...o })
export const state = (t: Targetish, name: string, o: { duration?: number } = {}): Cue => ({ action: 'state', target: tid(t), state: name, ...o })
export const morph = (from: Targetish, to: Targetish, o: { duration?: number; ease?: Ease } = {}): Cue => ({ action: 'morph', target: tid(from), to: tid(to), ...o })
export const set = (t: Targetish, prop: string, to: Value, o: { duration?: number; ease?: Ease; interrupt?: boolean; anchor?: 'center' } = {}): Cue => ({ action: 'set', target: tid(t), prop, to, ...o })
/** Draw a path's stroke on from its start (its `trim` from 0 to 1). */
export const trace = (t: Targetish, o: { duration?: number; ease?: Ease } = {}): Cue => sequence(set(t, 'trim', 0), set(t, 'trim', 1, { duration: o.duration ?? 900, ease: o.ease ?? 'inOut' }))
/** Draw attention to a target with a ring (its stroke), or take the ring away (`on: false` removes the stroke:
 *  for targets that have no stroke of their own). */
export const highlight = (t: Targetish, o: { on?: boolean; color?: string; width?: number; duration?: number } = {}): Cue =>
  o.on === false
    ? parallel(set(t, 'strokeWidth', 0, { duration: o.duration ?? 250 }), { seq: [wait(o.duration ?? 250), set(t, 'stroke', 'none')] })
    : parallel(set(t, 'stroke', o.color ?? '{{accent}}'), set(t, 'strokeWidth', o.width ?? 3, { duration: o.duration ?? 250 }))
/** Cursor moves, clicks and drags take a `sound`, placed at their moment of impact (a click's press). */
export const cursor = {
  move: (t: Targetish, o: { duration?: number; who?: string; sound?: Sound | Sound[] } = {}): Cue => ({ action: 'move', target: tid(t), ...o }),
  click: (t: Targetish, o: { hold?: number; pulse?: boolean; who?: string; sound?: Sound | Sound[] } = {}): Cue => ({ action: 'click', target: tid(t), ...o }),
  drag: (from: Targetish, to: Targetish, o: { carry?: boolean; duration?: number; who?: string; sound?: Sound | Sound[] } = {}): Cue => ({ action: 'drag', target: tid(from), to: tid(to), ...o }),
  /** Hold on to `t` for `duration`: the cursor goes wherever it goes (pair with a press, and a morph or moves of `t`). */
  hold: (t: Targetish, duration: number, o: { who?: string } = {}): Cue => ({ action: 'hold', target: tid(t), duration, ...o }),
  hide: (o: { duration?: number; who?: string } = {}): Cue => ({ action: 'cursor', visible: false, ...o }),
  show: (o: { duration?: number; who?: string } = {}): Cue => ({ action: 'cursor', visible: true, ...o }),
  /** Arrow, crosshair (drawing) or I-beam (text). Switches at once. */
  shape: (shape: CursorShape): Cue => ({ action: 'cursor', shape, duration: 0 }),
  /** Design tool: drag out the target's box from its top-left corner (pair it with a `chrome` node to show the selection). */
  draw: (t: Targetish, o: { duration?: number; who?: string } = {}): Cue => ({ action: 'draw', target: tid(t), ...o }),
  /** Design tool: drag the corner-radius handle until the target's corners have radius `to`. */
  round: (t: Targetish, to: number, o: { duration?: number; who?: string } = {}): Cue => ({ action: 'round', target: tid(t), to, ...o }),
}
/** Design-tool selection chrome around `of`: outline, corner handles, live size label, radius handle. */
export const selection = (id: string, of: Targetish, o: { handles?: boolean; size?: boolean; radius?: boolean; color?: string; opacity?: number } = {}): Node =>
  ({ type: 'group', id, opacity: o.opacity, chrome: { of: tid(of), handles: o.handles ?? true, size: o.size ?? true, radius: o.radius, color: o.color } })
export const camera = {
  fit: (t: Targetish | Targetish[], o: { cover?: boolean; raised?: boolean; yaw?: number; pitch?: number; pad?: number; maxZoom?: number; area?: [number, number, number, number] | Targetish; duration?: number; ease?: Ease } = {}): Cue => ({ action: 'camera', fit: Array.isArray(t) ? t.map(tid) : tid(t), ...o, area: o.area === undefined || Array.isArray(o.area) ? o.area as [number, number, number, number] | undefined : tid(o.area) }),
  reset: (o: { duration?: number; ease?: Ease } = {}): Cue => ({ action: 'camera', reset: true, ...o }),
  /** WebGL depth: turn the camera around what it frames (degrees). Flat (no effect) in the SVG renderer. */
  orbit: (o: { yaw?: number; pitch?: number; duration?: number; ease?: Ease }): Cue => ({ action: 'camera', ...o }),
}

/** A production. Theme tokens (`theme.*` in props) are declared as color parameters with the default theme. */
export function production(o: { cursors?: Source['cursors']; size: [number, number]; fps?: number; background?: string; seed?: number; fonts: Font[]; stage: Node; script: Cue; tail?: number; loop?: boolean; poster?: number; params?: Source['params']; direction?: Source['direction']; layouts?: Source['layouts']; theme?: Partial<Theme> }): Source {
  const { theme: t, params, ...rest } = o
  const themeParams = Object.fromEntries(Object.entries({ ...THEME, ...t }).map(([k, v]) => [k, { type: 'color' as const, default: v }]))
  return { version: 1, fps: 60, background: '#ffffff', seed: 1, ...rest, params: { ...themeParams, ...params } }
}
