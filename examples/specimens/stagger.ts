// A list arrives in a stagger.
import { reveal, sequence, stagger, wait } from '../../src/author'
import { card, column, film, label, line, rect, row, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Stagger', line: 'Cues run in sequence, in parallel or in a stagger. Here five rows start 90 ms apart.', cue: 'stagger(90, rows.map((r) => reveal(r)))' }

const names = ['Pick up linen', 'Water the ferns', 'Call the framer', 'Return library books', 'Book the van']
const tints = ['#c9d7ff', '#c8f0d8', '#ffd9a8', '#f6c9e4', '#d9d3ff']
const rows = names.map((n, i) => row({ id: `r${i}`, width: 'fill', gap: 12, align: 'center' }, rect({ width: 14, height: 14, radius: 7, fill: tints[i] }), label('l', n, 17)))

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    card('list', { width: 380, pad: 22, gap: 16 }, label('t', 'Saturday', 22, 700, theme.ink), line(120), ...rows)),
  sequence(wait(300), stagger(90, rows.map((_, i) => reveal(`r${i}`, { from: 'below' })))),
)
