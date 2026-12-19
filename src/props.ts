// A first prop library. Each prop is a function of typed params returning a Ref: a node tree with
// named parts (anchors for choreography) and paint-only states.
import { column, group, path, rect, ref, row, text } from './author'
import type { Font } from './model'

export const INTER: Font[] = [400, 500, 600, 700].map((weight) => ({
  family: 'Inter', weight, src: `assets/fonts/Inter-${({ 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold' } as const)[weight as 400]}.ttf`,
}))

export const theme = { ink: '#0f1222', body: '#1b1d29', muted: '#8a8fa3', line: '#dfe1ea', accent: '#6d5dfc', accentSoft: '#eeebff', surface: '#ffffff', well: '#f6f7fb' }
const SHADOW = { y: 14, blur: 36, color: '#0b1020', opacity: 0.12 }
const MAGNIFIER = 'M8 14.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z M12.8 12.8 17 17'

export function Headline(o: { id: string; text: string; size?: number }) {
  return ref({ ...text({ id: o.id, text: o.text, font: { size: o.size ?? 60, weight: 700 }, fill: theme.ink }), id: o.id })
}

/** A search field. Parts: `field` (the box to click), `query` (typed text), `caret`, `placeholder`. States: focused. */
export function SearchBar(o: { id: string; placeholder: string; width?: number }) {
  const node = column(
    { id: o.id, kind: 'rect', pad: 10, width: o.width ?? 640, fill: theme.surface, radius: 18, shadow: SHADOW,
      states: { focused: { field: { stroke: theme.accent }, 'field.input.caret': { opacity: 1 } } } },
      row({ id: 'field', kind: 'rect', width: 'fill', height: 56, pad: [0, 18, 0, 18], gap: 12, align: 'center', fill: theme.well, stroke: theme.line, strokeWidth: 1.5, radius: 12 },
        path({ id: 'icon', d: MAGNIFIER, width: 18, height: 18, stroke: theme.muted, strokeWidth: 2 }),
        group({ id: 'input', width: 'fill', height: 26 },
          text({ id: 'placeholder', text: o.placeholder, font: { size: 19 }, fill: theme.muted }),
          text({ id: 'query', text: '', font: { size: 19, weight: 500 }, fill: theme.body }),
          rect({ id: 'caret', x: 1, y: 0, width: 2, height: 25, fill: theme.accent, opacity: 0 }),
        ),
      ),
  )
  const r = ref({ ...node, id: o.id })
  return { ...r, field: r.part('field'), query: r.part('field.input.query') }
}

/** A results card. Parts: `r0..rN` rows. Row states: picked. */
export function Results(o: { id: string; items: string[]; width?: number }) {
  const node = column(
    { id: o.id, kind: 'rect', width: o.width ?? 640, pad: 10, gap: 2, fill: theme.surface, radius: 18, shadow: SHADOW },
    ...o.items.map((label, i) =>
      row({ id: `r${i}`, kind: 'rect', width: 'fill', pad: [15, 16, 15, 16], gap: 12, align: 'center', radius: 12, fill: theme.surface,
            states: { picked: { '': { fill: theme.accentSoft }, label: { fill: theme.accent } } } },
        rect({ id: 'dot', width: 10, height: 10, radius: 5, fill: theme.line }),
        text({ id: 'label', text: label, font: { size: 18, weight: 500 }, fill: theme.body }),
      ),
    ),
  )
  const r = ref({ ...node, id: o.id })
  return { ...r, row: (i: number) => r.part(`r${i}`), rows: o.items.map((_, i) => r.part(`r${i}`)) }
}
