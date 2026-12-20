// Shared frame for the gallery specimens: one small stage, the house fonts and palette, and a few
// plain building blocks. Each specimen shows one capability, with invented content only.
import { column, cursor, group, production, rect, row, sequence, text } from '../../src/author'
import { INTER, theme } from '../../src/props'
import type { Cue, Node, Source } from '../../src/model'

export const W = 960, H = 540

/** What the gallery shows next to the film. `variants` compile the same source more than once. */
export interface Meta {
  title: string
  line: string
  cue: string
  variants?: { label: string; options: { layout?: string; direction?: string; params?: Record<string, string> } }[]
}

/** A specimen film. One that never uses the cursor hides it from the first frame. */
export const film = (stage: Node, script: Cue, o: Partial<Parameters<typeof production>[0]> = {}): Source => {
  const pointed = /"action":"(click|move|drag)"/.test(JSON.stringify(script))
  return production({ size: [W, H], fonts: INTER, background: theme.canvas, tail: 900, stage, script: pointed ? script : sequence(cursor.hide({ duration: 0 }), script), ...o })
}

export const label = (id: string, s: string, size = 15, weight = 500, fill: string = theme.body) =>
  text({ id, text: s, font: { size, weight }, fill })

export const card = (id: string, o: Omit<Parameters<typeof column>[0], 'id'>, ...children: Node[]) =>
  column({ id, kind: 'rect', pad: 18, gap: 10, radius: 16, fill: theme.surface, shadow: { y: 10, blur: 30, color: theme.shadow, opacity: 0.08 }, ...o }, ...children)

/** A grey line standing in for text that isn't the point. */
export const line = (width: number | 'fill', id?: string) => rect({ ...(id && { id }), width, height: 10, radius: 5, fill: theme.divider })

export const spacer = () => group({ width: 'fill', height: 1 })

/** A button. With `done`, it has a state `done` that turns it green and swaps its label. */
export const button = (id: string, s: string, primary = true, done?: string) =>
  row({ id, kind: 'rect', pad: [10, 18, 10, 18], radius: 10, fill: primary ? theme.accent : theme.surface, stroke: primary ? undefined : theme.line, strokeWidth: primary ? undefined : 1,
        ...(done && { states: { done: { '': { fill: theme.success }, label: { hidden: true }, done: { hidden: false } } } }) },
    label('label', s, 15, 600, primary ? theme.onAccent : theme.ink),
    ...(done ? [{ ...label('done', done, 15, 600, theme.onAccent), hidden: true }] : []))

export { column, group, rect, row, text, theme }
