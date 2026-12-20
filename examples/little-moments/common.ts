// Shared by every Little Moments film: the closing signature and a few small helpers. Nothing else is shared on
// purpose: each film has its own visual language.
import { column, set, text, parallel } from '../../src/author'
import type { Cue, Node, Sound } from '../../src/model'

export const W = 1920, H = 1080

/** "made with jellybean": lowercase, small, generously tracked, in screen space. `ink` per film. */
export const signature = (ink: string, o: { y?: number; size?: number; weight?: number } = {}): Node =>
  column({ id: 'signature', screen: true, x: 0, y: o.y ?? H / 2 - 20, width: W, align: 'center', opacity: 0 },
    text({ id: 'sig', text: 'made with jellybean', font: { size: o.size ?? 30, weight: o.weight ?? 400, letterSpacing: 1.2 }, fill: ink }))

/** The signature arrives: a slow fade and a 6 px rise. */
export const sign = (duration = 900): Cue => parallel(
  set('signature', 'ty', 6), set('signature', 'opacity', 1, { duration, ease: 'out' }), set('signature', 'ty', 0, { duration: duration * 1.2, ease: 'out' }))

export { at } from '../../src/author'

/** A pitched sound. */
export const note = (voice: Sound & string, n: number, gain = 1, o: object = {}): Sound => ({ voice, note: n, gain, ...o }) as Sound
