// A toast comes in, stays long enough to read, and goes.
import { hide, reveal, sequence, wait } from '../../src/author'
import { card, column, film, label, line, rect, row, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Reveal and hide', line: 'What comes in can go out. A toast arrives from below, waits to be read and fades away.', cue: "reveal('toast', { from: 'below' }), wait(1400), hide('toast')" }

export default film(
  column({ align: 'center', justify: 'end', width: 960, height: 540, pad: [0, 0, 56, 0] },
    card('toast', { width: 360, pad: 16 },
      row({ gap: 12, align: 'center' }, rect({ width: 30, height: 30, radius: 15, fill: theme.successSoft }),
        column({ gap: 4 }, label('t', 'Saved to Recipes', 16, 600, theme.ink), label('s', 'Lemon and thyme loaf', 14, 500, theme.muted))))),
  sequence(wait(400), reveal('toast', { from: 'below' }), wait(1400), hide('toast', { duration: 500 }), wait(300)),
)
