// Direction presets (R11): pacing and motion treatment applied at compile time. A direction never changes the
// choreography (which cues, in which order, on which targets); it changes how they are performed. The
// compiled tracks are fully explicit, so nothing changes after compilation.
//
// Override rules: a direction only fills what a cue leaves unset (reveal style, stagger, ease, camera zoom);
// `tempo` and `hold` apply to every cue. To override a preset, spread it: `{ ...DIRECTIONS.tutorial, tempo: 1.2 }`.
import type { Cue, Ease, Ms } from './model'

export interface Direction {
  name: string
  /** Multiplies every time in the production: durations, waits, staggers, typing, cursor travel. */
  tempo?: number
  /** Motion ease for cursor travel, drags, morphs and camera moves (default 'house'). */
  ease?: Ease
  /** Defaults for reveal cues that don't say. */
  reveal?: { from?: 'below' | 'fade' | 'scale'; stagger?: Ms }
  /** Extra stillness after each click, state change, drag and typed run, so a viewer can read the result. */
  hold?: Ms
  /** Multiplies camera fit zoom limits (default limit 2). */
  zoom?: number
}

export const DIRECTIONS = {
  /** Brisk and confident: short holds, punchy scale-ins, tighter camera. */
  commercial: { name: 'commercial', tempo: 0.8, ease: 'house', reveal: { from: 'scale', stagger: 55 }, hold: 0, zoom: 1.15 },
  /** Paced for learning: slower, soft eases, fades, and a beat after every action. */
  tutorial: { name: 'tutorial', tempo: 1.3, ease: 'inOut', reveal: { from: 'fade', stagger: 110 }, hold: 450, zoom: 1 },
} satisfies Record<string, Direction>

export const resolveDirection = (d: Direction | string | undefined): Direction | undefined => {
  if (d === undefined || typeof d !== 'string') return d
  const preset = (DIRECTIONS as Record<string, Direction>)[d]
  if (!preset) throw new Error(`unknown direction "${d}" (have: ${Object.keys(DIRECTIONS).join(', ')})`)
  return preset
}

const HOLD_AFTER = new Set(['click', 'state', 'drag', 'type'])

/** Fill a direction's defaults into the cue tree and add its holds. Same cues, same order, same targets. */
export function direct(cue: Cue, d: Direction): Cue {
  if ('seq' in cue) return { seq: cue.seq.map((c) => direct(c, d)) }
  if ('par' in cue) return { ...cue, par: cue.par.map((c) => direct(c, d)) }
  if ('wait' in cue) return cue
  let out: Cue = cue
  if (cue.action === 'reveal') out = { ...cue, from: cue.from ?? d.reveal?.from, stagger: cue.stagger ?? d.reveal?.stagger }
  if (cue.action === 'camera' && cue.fit) out = { ...cue, maxZoom: (cue.maxZoom ?? 2) * (d.zoom ?? 1) }
  return d.hold && HOLD_AFTER.has(cue.action) ? { seq: [out, { wait: d.hold }] } : out
}
