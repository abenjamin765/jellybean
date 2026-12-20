// A state that changes layout: an item opens and everything below slides down to make room.
import { cursor, sequence, state, wait } from '../../src/author'
import { card, column, film, label, line, row, spacer, theme, type Meta } from './kit'
import type { Node } from '../../src/model'

export const meta: Meta = { title: 'Relayout', line: 'A state can change size, layout or visibility. Every box it moves animates to its new place.', cue: "state('q2', 'open')" }

const item = (id: string, q: string): Node => column({ id, width: 'fill', gap: 10, states: { open: { body: { hidden: false } } } },
  row({ id: 'head', width: 'fill', align: 'center' }, label('q', q, 17, 600, theme.ink), spacer(), label('plus', '+', 20, 500, theme.muted)),
  column({ id: 'body', width: 'fill', gap: 8, hidden: true }, line('fill'), line('fill'), line(180)))

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    card('faq', { width: 460, pad: 24, gap: 20 }, item('q1', 'When do you deliver?'), item('q2', 'Can I change my order?'), item('q3', 'Do you take returns?'))),
  sequence(wait(400), cursor.click('q2.head'), state('q2', 'open', { duration: 600 }), wait(500)),
)
