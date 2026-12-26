// The data model. Everything here is plain JSON: a Source is what authors (or agents)
// write; a Compiled production is what the player and exporter consume.

import type { Param } from './params'
import type { Direction } from './direction'

export type Ms = number
/** Hex color, 'none', a parameter placeholder, or a gradient: `linear(180deg, #a, #b 40%, #c)` / `radial(#a, #b)`.
 *  @pattern ^(#[0-9a-fA-F]{3,8}|none|\{\{[\w.-]+\}\}|(linear|radial)\(.+\))$ */
export type Color = string
export type Pad = number | [number, number, number, number] // top right bottom left

export interface Shadow { y: number; blur: number; color: Color; opacity: number }
export interface Font {
  /** @pattern ^[\w -]+$ */
  family: string
  weight: number
  style?: 'normal' | 'italic'
  /** Relative path to a bundled font file: no URLs, no absolute paths, no `..`. @pattern ^(?![/\\])(?![a-zA-Z][\w+.-]*:)(?!.*\.\.)[\w./ -]+\.(ttf|otf)$ */
  src: string
}

/** A scene node as authored. `id` is local; the compiler prefixes it with its ancestors' ids. */
export interface Node {
  /** @pattern ^[\w-]+$ */
  id?: string
  type: 'group' | 'rect' | 'text' | 'path' | 'image'
  // layout: a node with `layout` stacks its children; otherwise children sit at their x/y
  layout?: { dir: 'row' | 'column'; gap?: number; pad?: Pad; align?: 'start' | 'center' | 'end'; /** Main-axis placement of the stack's content (default start). */ justify?: 'start' | 'center' | 'end' }
  x?: number
  y?: number
  width?: number | 'fill'
  height?: number
  // paint
  fill?: Color
  stroke?: Color
  strokeWidth?: number
  radius?: number
  shadow?: Shadow
  clip?: boolean
  opacity?: number
  /** Drawing order among its siblings (higher is drawn later, on top; default 0, ties keep source order). Layout
   *  order is unchanged, so a picture can sit in a grid's middle and still be drawn above its neighbours. Animate with `set(t, 'order', n)` (a step). */
  order?: number
  /** Path only: how much of the stroke is drawn, 0…1 from the path's start (draw-on lines). Animate with `set(t, 'trim', v)` or `trace(t)`. */
  trim?: number
  /** Gaussian blur of the node and its subtree, in px (standard deviation). Animate with `set(t, 'blur', v)`; states can change it. */
  blur?: number
  /** Rotation in degrees, clockwise, about the box centre (animatable as `rotate`). */
  rotate?: number
  /** How the node (with its subtree) mixes with what is already drawn under it: `screen` adds light (glows, flares),
   *  `multiply` darkens (shade, ink). Inside a clipped, blurred or translucent group it only sees that group's own content. */
  blend?: 'screen' | 'multiply'
  /** Laid out (so it has a box) but takes no space and is not drawn. States toggle it. */
  hidden?: boolean
  /** Stable identity of a list item (a row's record id or content). `morph` between two trees with keyed items
   *  matches items by key: kept items slide to their new place, items only in the source fade out while the rest
   *  close over them, items only in the target fade in. */
  key?: string
  /** Screen space: drawn over the scene, unaffected by the camera (title cards, captions, lower-thirds).
   *  Only on direct children of the stage. */
  screen?: boolean
  // text
  text?: string
  /** Wrap text to at most this width; the box shrinks to the widest line (like CSS max-width on an inline-block).
   *  A numeric `width` on a text node also wraps, to exactly that width. */
  maxWidth?: number
  /** Stop after this many lines, ending the last one with an ellipsis. */
  maxLines?: number
  /** Alignment of wrapped lines inside the box. */
  textAlign?: 'start' | 'center' | 'end'
  font?: { size: number; weight?: number; style?: 'normal' | 'italic'; /** @pattern ^[\w -]+$ */ family?: string; lineHeight?: number; /** px added after each character, like CSS letter-spacing (negative tightens headings) */ letterSpacing?: number }
  // path (in the node's own box coordinates)
  /** SVG path data only. @pattern ^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]*$ */
  d?: string
  /**
   * Overrides per named state, by part path ('' = this node): { focused: { field: { stroke: '#6d5dfc' } } }.
   * Paint props animate as tracks; layout props (size, position, stack, hidden) trigger a relayout
   * whose resolved boxes are interpolated.
   */
  states?: Record<string, Record<string, StateOverride>>
  /** Depth (px toward the viewer) for the WebGL renderer: the node and its subtree become a layer that separates
   *  from the scene; animate it with `set(t, 'z', …)`. The SVG renderer draws it flat (ignores z). */
  z?: number
  /** Depth: thickness in px. A rect or path becomes a solid: its outline goes this far back from its face (at `z`, default
   *  `extrude`: standing on the page), never below the page, with one shadow. The SVG renderer draws only the face. */
  extrude?: number
  /** Colour of an extruded node's walls (default: its fill, darkened). Walls are shaded by the way they face. */
  side?: Color
  /** Image only: a bundled image (png or jpg; resvg can't decode webp), relative like fonts: no URLs, no absolute paths, no `..`. Needs width and height.
   *  @pattern ^(?![/\\])(?![a-zA-Z][\w+.-]*:)(?!.*\.\.)[\w./ -]+\.(png|jpe?g)$ */
  src?: string
  /** Image only: cover (fill the box, crop; default), contain (fit inside, letterbox) or fill (stretch). Corners follow `radius`; radius ≥ half the size is a circle. */
  fit?: 'cover' | 'contain' | 'fill'
  /** Text only: how the words are performed when revealed by word or typed (src/score.ts). The text stays plain text. */
  score?: ScoreMark[]
  /** Design-tool selection chrome drawn around another node (`of`), following its box every frame: an outline,
   *  optional corner handles, a live "W × H" size label and a corner-radius handle. On a text node the outline
   *  hugs the characters shown so far. The node's own box is ignored. */
  chrome?: { of: Target; handles?: boolean; size?: boolean; radius?: boolean; color?: Color }
  children?: Node[]
}

export interface Paint { fill: Color; stroke: Color; opacity: number; radius: number }
/**
 * Score cues (a small proven subset). Tempo: `rush` (quicker through the range). Pause: `rest` (before it),
 * `hold` (after it). Emphasis: `stress`, `soften`. Grouping: `reveal` (the range arrives as one unit).
 * Motion: `enter` (entrance for these words when revealed: `enter` field, default below).
 */
export type ScoreCue = 'hold' | 'rest' | 'rush' | 'stress' | 'soften' | 'reveal' | 'enter'
export interface ScoreMark {
  /** A word ("never", "never#2" for the second), a word index, or an inclusive [from, to] range of either. */
  at: string | number | [string | number, string | number]
  cues: ScoreCue[]
  /** Length of `rest` / `hold` (else the direction's prosody). */
  ms?: Ms
  enter?: 'below' | 'fade' | 'scale'
}
/** Default amounts for score cues; supplied by direction presets. */
export interface Prosody {
  hold?: Ms; rest?: Ms
  /** Interval multiplier inside `rush` (0.5 = twice as quick). */
  rush?: number
  /** Typing interval multiplier on `stress`ed words (deliberate). */
  stress?: number
  /** Pause after sentence-ending words (half after clause punctuation), with or without a score. Default 0. */
  punctuation?: Ms
}

/** A node change for one layout variant: anything a state can change, plus text size, copy and wrapping. */
export interface NodeOverride extends Omit<StateOverride, 'font' | 'anchor'> {
  font?: { size?: number; weight?: number; lineHeight?: number }
  text?: string
  maxWidth?: number; maxLines?: number; textAlign?: 'start' | 'center' | 'end'
}
/** An alternate layout of the same film for another frame size (portrait, square, a tighter end frame…). Same script. */
export interface LayoutVariant {
  size: [number, number]
  /** Changes by node address (as cue targets name them, e.g. "app.side"). */
  nodes?: Record<string, NodeOverride>
}

export interface StateOverride {
  fill?: Color; stroke?: Color; opacity?: number; radius?: number; blur?: number
  width?: number | 'fill'; height?: number; x?: number; y?: number; hidden?: boolean
  /** Resize about the centre instead of the top-left corner. For nodes placed by x/y with a numeric size (a stack places its own children). */
  anchor?: 'center'
  /** Text only: a different weight (a step at the middle of the transition; the text reflows to its new width). */
  font?: { weight?: number }
  layout?: { dir?: 'row' | 'column'; gap?: number; pad?: Pad; align?: 'start' | 'center' | 'end'; /** Main-axis placement of the stack's content (default start). */ justify?: 'start' | 'center' | 'end' }
}
export const PAINT_PROPS = ['fill', 'stroke', 'opacity', 'radius', 'blur'] as const
export interface Box { x: number; y: number; w: number; h: number }

/** A node after layout: absolute stage-space box, full id, text metrics. */
export interface Resolved extends Omit<Node, 'children' | 'layout' | 'width' | 'height' | 'x' | 'y' | 'id'> {
  /** @pattern ^[\w.-]+$ */
  id: string
  box: Box
  baseline?: number
  /** Prefix advance (px) after each grapheme: advances[i] = width of the first i graphemes. */
  advances?: number[]
  graphemes?: string[]
  /** Wrapped text: lines are broken (src/lines.ts) at render time from the graphemes shown so far. */
  wrap?: { width: number; lineHeight: number; align?: 'start' | 'center' | 'end' }
  hidden?: boolean
  children: Resolved[]
}

export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'house' | 'settle' | 'trip' | 'layout' | 'step' | [number, number, number, number]
export type Value = number | string

export interface Segment { t0: Ms; t1: Ms; to: Value; ease: Ease; cue: string; from?: Value; /** A hand-off: the speed (units/ms) of the move it took over, so it leaves at that speed instead of from rest. */ v0?: number }
export interface Track { base: Value; segments: Segment[] }

// ---- semantic choreography (serializable)
/** `touch`: a fingertip indicator for phone films (tap = click, long-press = click with `hold`, swipe = drag). */
export type CursorShape = 'arrow' | 'cross' | 'text' | 'touch'
export type Target = string // 'search.field' — a node id path; anchors are the box center
export type Cue =
  | { seq: Cue[] }
  | { par: Cue[]; stagger?: Ms }
  | { wait: Ms }
  | (ActionCue & { /** Sound on the timeline at the cue's moment of impact (a click's press, each typed key, each revealed word; else its start). */ sound?: Sound | Sound[] })

export type ActionCue =
  { action: 'reveal'; target: Target; by?: 'node' | 'word'; from?: 'below' | 'fade' | 'scale'; duration?: Ms; stagger?: Ms }
  | { action: 'hide'; target: Target; duration?: Ms }
  | { /** Which cursor (a name from the production's `cursors`); default the main one. */ who?: string; action: 'move'; target: Target; duration?: Ms }
  | { /** Which cursor (a name from the production's `cursors`); default the main one. */ who?: string; action: 'click'; target: Target; /** Keep pressing this long (a long-press). */ hold?: Ms; /** A ring pulses out from the press (default: on for the touch cursor, off otherwise). */ pulse?: boolean }
  | { action: 'type'; target: Target; text: string; interval?: Ms; /** Cadence for this text (else the node's score). */ score?: ScoreMark[] }
  | { action: 'state'; target: Target; state: string; duration?: Ms }
  /** Shared-element transition: `target` (visible) becomes `to` (a different node, usually hidden). */
  | { action: 'morph'; target: Target; to: Target; duration?: Ms; ease?: Ease }
  /** Press on `target`, carry it to `to` and release; with `carry`, the object morphs into `to` on the way. */
  /** The cursor holds on to `target` for `duration`: wherever the target goes (a morph, a lift, the camera), the cursor goes with it. */
  | { /** Which cursor (a name from the production's `cursors`); default the main one. */ who?: string; action: 'hold'; target: Target; duration: Ms }
  | { /** Which cursor (a name from the production's `cursors`); default the main one. */ who?: string; action: 'drag'; target: Target; to: Target; carry?: boolean; duration?: Ms }
  | { action: 'set'; target: Target; prop: string; to: Value; duration?: Ms; ease?: Ease; /** Take over from an earlier move on the same property that is still running, from wherever it is at this cue's start (instead of a conflict). */ interrupt?: boolean; /** With `width` or `height`: keep the centre where it is, instead of the left or top edge. */ anchor?: 'center' }
  /** Show or hide the cursor actor (fades over `duration`, default 250 ms), or change its shape. */
  | { /** Which cursor (a name from the production's `cursors`); default the main one. */ who?: string; action: 'cursor'; visible?: boolean; shape?: CursorShape; duration?: Ms }
  /** Design tool: press at the target's top-left and drag out its box (it grows from nothing under the cursor). */
  | { /** Which cursor (a name from the production's `cursors`); default the main one. */ who?: string; action: 'draw'; target: Target; duration?: Ms }
  /** Design tool: grab the corner-radius handle (top-left) and drag it until the corners have radius `to`. */
  | { /** Which cursor (a name from the production's `cursors`); default the main one. */ who?: string; action: 'round'; target: Target; to: number; duration?: Ms }
  | { action: 'camera'; /** Fill the frame with the target (crop it) instead of fitting it inside: a picture that grows until its edges are gone. */ cover?: boolean; /** One target, or several framed together (union of their boxes); the camera keeps framing them as layout changes, until the next camera cue. */ fit?: Target | Target[]; pad?: number; maxZoom?: number; /** Screen rect [x, y, w, h] to frame into, when part of the frame is taken (a screen-space panel), or a node whose resting box is that rect (follows layout variants). Default: the whole frame. */ area?: [number, number, number, number] | Target; reset?: true; /** WebGL only: orbit the camera around what it frames (degrees; yaw turns left/right, pitch tilts up/down). Flat in SVG. */ yaw?: number; pitch?: number; /** WebGL only, with `fit`: aim at the target's height (its `z` when the move lands) instead of the page under it, so a raised target stays centred while the camera orbits. The next fit or reset aims at the page again. */ raised?: boolean; duration?: Ms; ease?: Ease }
  /** A sound at this point of the script (takes no time). */
  | { action: 'sound' }

/** Synthesized voices (src/audio.ts): original, generated from math and a seed. */
export type Voice = 'tick' | 'tap' | 'pop' | 'thock' | 'pluck' | 'bell' | 'kick' | 'hat' | 'sub' | 'pad' | 'swell' | 'keys'
/** A voice, or a voice with `note` (semitones from its base pitch), `gain` (×), `pan` (−1…1), `ms` (length), `wet` (reverb send 0…1), `delay` (ms after the hit). */
/** `lp`: a low-pass cutoff in Hz (two one-pole stages), for sound that's muffled or far away. */
export type Sound = Voice | { voice: Voice; note?: number; gain?: number; pan?: number; ms?: Ms; wet?: number; delay?: Ms; lp?: number }
export interface AudioEvent { t: Ms; voice: Voice; note?: number; gain?: number; pan?: number; ms?: Ms; wet?: number; lp?: number }

export interface Source {
  version: 1
  size: [number, number]
  fps: number
  background: Color
  seed: number
  fonts: Font[]
  /** Root stage node; the cursor actor is added by the compiler. */
  stage: Node
  script: Cue
  /** Time after the last cue before the production ends. */
  tail?: Ms
  /** Loop seamlessly: after the tail, every animated value eases back to where it started, so the end is the start. */
  loop?: boolean
  poster?: Ms
  /** Exposed parameters: each `{{name}}` in the source is bound from these (or values passed to compile). */
  /** More cursors (multiplayer): each a separate actor with its own colour and name tag, driven by cursor cues with
   *  `who: '<name>'` and addressed as `cursor.<name>` by `set`. They start hidden; `cursor.show({ who })` brings one in. */
  cursors?: Record<string, { color: Color; label?: string; start?: [number, number]; /** How this person moves: the ease of their free travel (moves, and the way to a click or drag), or one per axis. */ ease?: Ease | { x: Ease; y: Ease } }>
  /** Alternate layouts by name (compile with `layout: 'portrait'`, CLI `--layout portrait`). */
  layouts?: Record<string, LayoutVariant>
  params?: Record<string, Param>
  /** Direction preset name or object (compile options override it). */
  direction?: Direction | string
}

export interface CueInfo { id: string; action: string; target?: string; t0: Ms; t1: Ms }
export interface Diagnostic { level: 'error' | 'warning'; code: string; message: string; path?: string }

export interface Compiled {
  version: 1
  size: [number, number]
  fps: number
  duration: Ms
  background: Color
  fonts: Font[]
  /** The layout variant this was compiled with, if any. */
  layout?: string
  /** Seamless loop: the state at `duration` is the state at 0 (players loop it; exports leave out the repeated frame). */
  loop?: true
  /** Every image `src` in the scene (for publishing and preloading). */
  images?: string[]
  poster: Ms
  scene: Resolved
  cursor: { start: [number, number]; /** Named cursors (multiplayer): drawn in their colour with a name tag. */ named?: Record<string, { color: Color; label: string; start?: [number, number] }> }
  /** Spans where the cursor is pinned to a node (cursor.hold): evaluate() moves it with the node. */
  holds?: { id: string; t0: Ms; t1: Ms; /** Track id of a named cursor (`cursor.<name>`); default the main one. */ cursor?: string }[]
  tracks: Record<string, Track> // key: `${nodeId}:${prop}` | `camera:cx` | `cursor:x` ...
  cues: CueInfo[]
  diagnostics: Diagnostic[]
  /** Sound events in time order (rendered by src/audio.ts into video exports). */
  audio?: AudioEvent[]
  /** The direction the timeline was compiled with (informational: tracks are already explicit). */
  direction?: Direction
}

/** What evaluate() returns: every track's value at t, plus inspection data. */
export interface Frame { t: Ms; values: Record<string, Value>; active: CueInfo[] }
