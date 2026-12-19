// The data model. Everything here is plain JSON: a Source is what authors (or agents)
// write; a Compiled production is what the player and exporter consume.

export type Ms = number
export type Color = string
export type Pad = number | [number, number, number, number] // top right bottom left

export interface Shadow { y: number; blur: number; color: Color; opacity: number }
export interface Font { family: string; weight: number; src: string }

/** A scene node as authored. `id` is local; the compiler prefixes it with its ancestors' ids. */
export interface Node {
  id?: string
  type: 'group' | 'rect' | 'text' | 'path'
  // layout: a node with `layout` stacks its children; otherwise children sit at their x/y
  layout?: { dir: 'row' | 'column'; gap?: number; pad?: Pad; align?: 'start' | 'center' | 'end' }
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
  // text
  text?: string
  font?: { size: number; weight?: number; family?: string; lineHeight?: number }
  // path (in the node's own box coordinates)
  d?: string
  /** Paint-only overrides per named state: { focused: { box: { stroke: '#6d5dfc' } } } (part id → props). */
  states?: Record<string, Record<string, Partial<Paint>>>
  children?: Node[]
}

export interface Paint { fill: Color; stroke: Color; opacity: number }
export interface Box { x: number; y: number; w: number; h: number }

/** A node after layout: absolute stage-space box, full id, text metrics. */
export interface Resolved extends Omit<Node, 'children' | 'layout' | 'width' | 'height' | 'x' | 'y' | 'id'> {
  id: string
  box: Box
  baseline?: number
  /** Prefix advance (px) after each grapheme: advances[i] = width of the first i graphemes. */
  advances?: number[]
  graphemes?: string[]
  children: Resolved[]
}

export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'house' | 'settle' | 'trip' | 'step' | [number, number, number, number]
export type Value = number | string

export interface Segment { t0: Ms; t1: Ms; to: Value; ease: Ease; cue: string; from?: Value }
export interface Track { base: Value; segments: Segment[] }

// ---- semantic choreography (serializable)
export type Target = string // 'search.field' — a node id path; anchors are the box center
export type Cue =
  | { seq: Cue[] }
  | { par: Cue[]; stagger?: Ms }
  | { wait: Ms }
  | { action: 'reveal'; target: Target; by?: 'node' | 'word'; from?: 'below' | 'fade' | 'scale'; duration?: Ms; stagger?: Ms }
  | { action: 'hide'; target: Target; duration?: Ms }
  | { action: 'move'; target: Target; duration?: Ms }
  | { action: 'click'; target: Target }
  | { action: 'type'; target: Target; text: string; interval?: Ms }
  | { action: 'state'; target: Target; state: string; duration?: Ms }
  | { action: 'set'; target: Target; prop: string; to: Value; duration?: Ms; ease?: Ease }
  | { action: 'camera'; fit?: Target; pad?: number; maxZoom?: number; reset?: true; duration?: Ms; ease?: Ease }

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
  poster?: Ms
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
  poster: Ms
  scene: Resolved
  cursor: { start: [number, number] }
  tracks: Record<string, Track> // key: `${nodeId}:${prop}` | `camera:cx` | `cursor:x` ...
  cues: CueInfo[]
  diagnostics: Diagnostic[]
}

/** What evaluate() returns: every track's value at t, plus inspection data. */
export interface Frame { t: Ms; values: Record<string, Value>; active: CueInfo[] }
