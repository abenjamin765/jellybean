// Typing into wrapping text: each new line relayouts, so the box grows smoothly.
import { sequence, type, wait } from '../../src/author'
import { card, column, film, group, label, line, rect, text, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Text that grows', line: 'Text is measured with the real font. When typing wraps to a new line, the box and everything below it make room.', cue: "type('note.input.body', '…')" }

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540, gap: 16 },
    card('note', { width: 420 },
      label('t', 'Note to the neighbours', 13, 600, theme.muted),
      group({ id: 'input', width: 384 },
        text({ id: 'body', text: '', width: 384, font: { size: 17, lineHeight: 1.45 }, fill: theme.ink }),
        rect({ id: 'caret', x: 1, y: 3, width: 2, height: 19, fill: theme.accent }))),
    card('below', { width: 420 }, line(220), line(160))),
  sequence(wait(300), type('note.input.body', 'The bike shed key is under the blue pot. Please lock it again after, and help yourself to the plums on the way out.', { interval: 32 })),
)
