// A keyed list morph: rows are matched by key, so removals, reorders and inserts read as such.
import { morph, sequence, wait } from '../../src/author'
import { card, column, film, group, label, rect, row, theme, type Meta } from './kit'
import type { Node } from '../../src/model'

export const meta: Meta = { title: 'List changes', line: 'Give rows a key and a morph between two lists removes, reorders and inserts rows instead of retyping them.', cue: "morph('before', 'after')  // rows carry key" }

const tint: Record<string, string> = { a: '#c9d7ff', b: '#ffd9a8', c: '#c8f0d8', d: '#f6c9e4', e: '#d9d3ff' }
const name: Record<string, string> = { a: 'Amber Lane', b: 'Birch Court', c: 'Cedar Row', d: 'Dune Walk', e: 'Elm Yard' }
const item = (k: string): Node => ({ ...row({ id: `r${k}`, kind: 'rect', width: 'fill', pad: 12, gap: 12, align: 'center', radius: 12, fill: theme.surface },
  rect({ width: 22, height: 22, radius: 11, fill: tint[k] }), label('l', name[k], 16, 600, theme.ink)), key: k })
const list = (id: string, keys: string, hidden = false) => column({ id, x: 0, y: 0, width: 360, gap: 8, hidden }, ...[...keys].map(item))

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    card('panel', { width: 400, pad: 20, fill: theme.well }, group({ width: 360, height: 216 }, list('before', 'abcd'), list('after', 'cabe', true)))),
  sequence(wait(600), morph('before', 'after', { duration: 900 }), wait(700)),
)
