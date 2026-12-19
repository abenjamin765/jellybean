// A first prop library. Each prop is a function of typed params returning a Ref: a node tree with
// named parts (anchors for choreography) and paint-only states.
import { column, group, path, rect, ref, row, text, type Ref } from './author'
import type { Font, Node } from './model'

export const INTER: Font[] = [400, 500, 600, 700].map((weight) => ({
  family: 'Inter', weight, src: `assets/fonts/Inter-${({ 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold' } as const)[weight as 400]}.ttf`,
}))

import { theme } from './theme'
export { THEME, theme, type Theme } from './theme'
const SHADOW = { y: 14, blur: 36, color: theme.shadow, opacity: 0.12 }
const MAGNIFIER = 'M8 14.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z M12.8 12.8 17 17'

/** A round profile picture (cover-fitted, circle-masked). */
export function Avatar(o: { id: string; src: string; size?: number; hidden?: boolean }): Node {
  const size = o.size ?? 48
  return { type: 'image', id: o.id, src: o.src, width: size, height: size, radius: size / 2, fit: 'cover', ...(o.hidden && { hidden: true }) }
}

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

/**
 * One object, three representations (H03): a compact order summary that expands into its
 * detail view and then becomes a fulfillment confirmation. Every part keeps its identity, so
 * state changes relayout and interpolate instead of swapping scenes.
 * Parts: `summary`, `summary.thumb`, `summary.badge`, `detail`, `detail.fulfill`, `confirm`.
 * States: expanded, fulfilled.
 */
export function OrderCard(o: { id: string; number: string; customer: string; items: { name: string; price: string }[]; total: string; widths?: [number, number, number]; shippedNote?: string }) {
  const [wc, we, wf] = o.widths ?? [380, 520, 440]
  const line = () => rect({ width: 'fill', height: 1, fill: theme.line })
  const priced = (id: string, label: string, price: string, weight = 400) =>
    row({ id, width: 'fill', align: 'center' },
      text({ id: 'label', text: label, font: { size: 15, weight }, fill: theme.body }),
      group({ width: 'fill', height: 1 }),
      text({ id: 'price', text: price, font: { size: 15, weight: weight === 400 ? 500 : weight }, fill: theme.body }))
  const node = column(
    { id: o.id, kind: 'rect', width: wc, pad: 16, gap: 16, radius: 18, fill: theme.surface, shadow: SHADOW, clip: true,
      states: {
        expanded: { '': { width: we, radius: 24 }, 'summary.thumb': { width: 88, height: 88, radius: 18 }, detail: { hidden: false } },
        fulfilled: {
          '': { width: wf }, detail: { hidden: true }, confirm: { hidden: false },
          'summary.badge': { fill: theme.successSoft }, 'summary.badge.status': { hidden: true }, 'summary.badge.done': { hidden: false },
        },
      } },
    row({ id: 'summary', width: 'fill', gap: 14, align: 'center' },
      rect({ id: 'thumb', width: 56, height: 56, radius: 12, fill: theme.highlight }),
      column({ id: 'meta', gap: 4 },
        text({ id: 'title', text: `Order ${o.number}`, font: { size: 18, weight: 600 }, fill: theme.ink }),
        text({ id: 'customer', text: `${o.customer} · ${o.items.length} items`, font: { size: 14 }, fill: theme.muted })),
      group({ width: 'fill', height: 1 }),
      row({ id: 'badge', kind: 'rect', pad: [6, 12, 6, 12], radius: 14, fill: theme.warnSoft },
        text({ id: 'status', text: 'Pending', font: { size: 13, weight: 600 }, fill: theme.warn }),
        text({ id: 'done', text: 'Fulfilled', font: { size: 13, weight: 600 }, fill: theme.success, hidden: true }))),
    column({ id: 'detail', width: 'fill', gap: 12, hidden: true },
      line(),
      ...o.items.map((it, i) => priced(`item${i}`, it.name, it.price)),
      line(),
      priced('total', 'Total', o.total, 600),
      column({ id: 'fulfill', kind: 'rect', width: 'fill', align: 'center', pad: [14, 0, 14, 0], radius: 12, fill: theme.accent },
        text({ id: 'label', text: 'Fulfill order', font: { size: 16, weight: 600 }, fill: theme.onAccent }))),
    row({ id: 'confirm', width: 'fill', gap: 10, align: 'center', hidden: true },
      rect({ width: 18, height: 18, radius: 9, fill: theme.success }),
      text({ id: 'note', text: o.shippedNote ?? `Shipped to ${o.customer.split(' ')[0]} · arrives Thursday`, font: { size: 14 }, fill: theme.muted })),
  )
  const r = ref({ ...node, id: o.id })
  return { ...r, summary: r.part('summary'), fulfill: r.part('detail.fulfill'), badge: r.part('summary.badge') }
}

/** A desktop app frame: traffic lights, a centered title, and a content area. */
export function AppWindow(o: { id: string; title: string; width: number; height: number }, ...content: (Node | Ref)[]) {
  const dot = (fill: string) => rect({ width: 11, height: 11, radius: 5.5, fill })
  return ref({
    ...column({ id: o.id, kind: 'rect', width: o.width, height: o.height, radius: 16, fill: theme.pane, stroke: theme.frame, strokeWidth: 1, shadow: { y: 24, blur: 60, color: theme.shadow, opacity: 0.16 }, clip: true },
      row({ id: 'bar', kind: 'rect', width: 'fill', height: 40, pad: [0, 16, 0, 16], gap: 8, align: 'center', fill: theme.chrome },
        dot('#ff5f57'), dot('#febc2e'), dot('#28c840'),
        group({ width: 'fill', height: 1 }),
        text({ id: 'title', text: o.title, font: { size: 13, weight: 600 }, fill: theme.chromeText }),
        group({ width: 'fill', height: 1 }), group({ width: 49, height: 1 })),
      rect({ width: 'fill', height: 1, fill: theme.divider }),
      ...content),
    id: o.id,
  })
}

/** A phone: bezel, a clipped screen with a status bar, then content. */
export function Phone(o: { id: string; width?: number; height?: number }, ...content: (Node | Ref)[]) {
  const w = o.width ?? 260, h = o.height ?? 520
  return ref({
    ...column({ id: o.id, kind: 'rect', width: w, height: h, pad: 9, radius: 42, fill: theme.device, shadow: { y: 24, blur: 60, color: theme.shadow, opacity: 0.22 } },
      column({ id: 'screen', kind: 'rect', width: 'fill', height: h - 18, pad: [14, 12, 12, 12], gap: 10, radius: 33, fill: theme.screen, clip: true },
        row({ width: 'fill', align: 'center', pad: [0, 10, 6, 10] },
          text({ text: '9:41', font: { size: 13, weight: 600 }, fill: theme.ink }),
          group({ width: 'fill', height: 1 }),
          rect({ width: 22, height: 10, radius: 3, fill: theme.ink })),
        ...content)),
    id: o.id,
  })
}

/** A compact list row for an order (the card's "collection" representation). */
export function ShipRow(o: { id: string; number: string; sub: string; hidden?: boolean; tint?: string }) {
  return ref({
    ...row({ id: o.id, kind: 'rect', width: 'fill', pad: [10, 12, 10, 12], gap: 10, align: 'center', radius: 12, fill: theme.surface, stroke: theme.divider, strokeWidth: 1, hidden: o.hidden },
      rect({ id: 'thumb', width: 30, height: 30, radius: 8, fill: o.tint ?? theme.highlight }),
      column({ gap: 2 },
        text({ id: 'title', text: `Order ${o.number}`, font: { size: 14, weight: 600 }, fill: theme.ink }),
        text({ id: 'sub', text: o.sub, font: { size: 12 }, fill: theme.muted })),
      group({ width: 'fill', height: 1 }),
      rect({ width: 8, height: 8, radius: 4, fill: theme.success })),
    id: o.id,
  })
}

/** A phone notification (the order's "on the go" representation). */
export function Notice(o: { id: string; title: string; body: string; hidden?: boolean; tint?: string }) {
  return ref({
    ...row({ id: o.id, kind: 'rect', width: 'fill', pad: 12, gap: 10, align: 'center', radius: 18, fill: theme.surface, hidden: o.hidden },
      rect({ id: 'thumb', width: 36, height: 36, radius: 10, fill: o.tint ?? theme.highlight }),
      column({ gap: 3 },
        text({ id: 'title', text: o.title, font: { size: 13, weight: 600 }, fill: theme.ink }),
        text({ id: 'body', text: o.body, font: { size: 12 }, fill: theme.muted }))),
    id: o.id,
  })
}

/** A plain placeholder block: the raw material an interface assembles from (hero 01). */
export function Block(o: { id: string; width: number; height: number; fill?: string; radius?: number }) {
  return ref({ ...rect({ id: o.id, width: o.width, height: o.height, radius: o.radius ?? 8, fill: o.fill ?? theme.accentSoft }), id: o.id })
}

/** A metric card. Parts: `label`, `value` (empty until typed). */
export function StatCard(o: { id: string; label: string; value?: string; hidden?: boolean }) {
  const r = ref({
    ...column({ id: o.id, kind: 'rect', width: 'fill', pad: 14, gap: 6, radius: 14, fill: theme.surface, stroke: theme.divider, strokeWidth: 1, hidden: o.hidden },
      text({ id: 'label', text: o.label, font: { size: 12, weight: 500 }, fill: theme.muted }),
      text({ id: 'value', text: o.value ?? '', font: { size: 24, weight: 700 }, fill: theme.ink })),
    id: o.id,
  })
  return { ...r, value: r.part('value') }
}

/** A bar chart card whose bars start flat. State `filled` grows them to their values (0–1). */
export function BarChart(o: { id: string; title: string; values: number[]; height?: number; hidden?: boolean }) {
  const h = o.height ?? 120
  return ref({
    ...column({ id: o.id, kind: 'rect', width: 'fill', pad: 16, gap: 12, radius: 14, fill: theme.surface, stroke: theme.divider, strokeWidth: 1, hidden: o.hidden,
      states: { filled: Object.fromEntries(o.values.map((v, i) => [`bars.b${i}`, { height: Math.max(4, Math.round(v * h)) }])) } },
      text({ id: 'title', text: o.title, font: { size: 13, weight: 600 }, fill: theme.body }),
      row({ id: 'bars', width: 'fill', height: h, gap: 8, align: 'end' },
        ...o.values.map((_, i) => rect({ id: `b${i}`, width: 'fill', height: 4, radius: 4, fill: i === o.values.length - 1 ? theme.accent : theme.accentSoft })))),
    id: o.id,
  })
}

/** A sidebar of navigation items; the first is selected. States `at0..atN` move the selection. Parts: `i0..iN`. */
export function SideNav(o: { id: string; items: string[]; width?: number; hidden?: boolean }) {
  const at = (k: number) => Object.fromEntries(o.items.flatMap((_, i) => [[`i${i}`, { fill: i === k ? theme.accentSoft : theme.well }], [`i${i}.label`, { fill: i === k ? theme.accent : theme.body }]]))
  const r = ref({
    ...column({ id: o.id, kind: 'rect', width: o.width ?? 150, pad: 10, gap: 4, radius: 14, fill: theme.well, hidden: o.hidden,
      states: Object.fromEntries(o.items.map((_, k) => [`at${k}`, at(k)])) },
      ...o.items.map((label, i) => row({ id: `i${i}`, kind: 'rect', width: 'fill', pad: [8, 10, 8, 10], radius: 8, fill: i === 0 ? theme.accentSoft : theme.well },
        text({ id: 'label', text: label, font: { size: 13, weight: 600 }, fill: i === 0 ? theme.accent : theme.body })))),
    id: o.id,
  })
  return { ...r, item: (i: number) => r.part(`i${i}`) }
}

/** A button. Parts: `label`. Variants: primary (filled accent) or secondary (outlined). */
export function Button(o: { id: string; label: string; variant?: 'primary' | 'secondary'; hidden?: boolean }) {
  const primary = (o.variant ?? 'primary') === 'primary'
  return ref({
    ...column({ id: o.id, kind: 'rect', pad: [10, 16, 10, 16], radius: 10, hidden: o.hidden, fill: primary ? theme.accent : theme.surface, stroke: primary ? undefined : theme.line, strokeWidth: 1 },
      text({ id: 'label', text: o.label, font: { size: 14, weight: 600 }, fill: primary ? theme.onAccent : theme.body })),
    id: o.id,
  })
}
