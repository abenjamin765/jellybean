// The cursor clicks a switch; the switch changes state.
import { cursor, sequence, state, wait } from '../../src/author'
import { card, column, film, label, rect, row, spacer, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Click and state', line: 'The cursor travels to a part by name and clicks it. A state is a named set of overrides that animates in.', cue: "cursor.click('switch'), state('switch', 'on')" }

const toggle = row({ id: 'switch', kind: 'rect', width: 52, height: 30, pad: 3, radius: 15, fill: theme.line, justify: 'start',
  states: { on: { '': { fill: theme.success, layout: { justify: 'end' } } } } }, rect({ id: 'knob', width: 24, height: 24, radius: 12, fill: theme.surface }))

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    card('panel', { width: 420, pad: 22 },
      row({ width: 'fill', align: 'center', gap: 12 }, column({ gap: 4 }, label('t', 'Quiet hours', 18, 600, theme.ink), label('s', 'Hold notifications after 9 pm', 14, 500, theme.muted)), spacer(), toggle))),
  sequence(wait(400), cursor.click('switch'), state('switch', 'on', { duration: 350 }), wait(400)),
)
