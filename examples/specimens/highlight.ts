// Ring a control before the cursor clicks it.
import { cursor, highlight, sequence, wait } from '../../src/author'
import { button, card, column, film, label, line, row, spacer, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Highlight', line: 'A ring draws the eye to one control before anything happens to it. Good for teaching a step.', cue: "highlight('save'), cursor.click('save')" }

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    card('form', { width: 440, pad: 24, gap: 14 }, label('t', 'Trip budget', 20, 700, theme.ink), line('fill'), line('fill'), line(200),
      row({ width: 'fill', gap: 10 }, spacer(), button('cancel', 'Cancel', false), button('save', 'Save budget')))),
  sequence(wait(500), highlight('save', { color: theme.highlight, width: 4 }), wait(500), cursor.click('save'), highlight('save', { on: false }), wait(300)),
)
