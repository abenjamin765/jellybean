// Direction: the same cues performed two ways.
import { camera, cursor, reveal, sequence, state, wait } from '../../src/author'
import { button, card, column, film, label, line, row, text, theme, type Meta } from './kit'

export const meta: Meta = {
  title: 'Direction', line: 'A direction sets tempo, easing, entrances and holds. Commercial is quick and cinematic; tutorial slows down and lets each step land.', cue: "direction: 'commercial' | 'tutorial'",
  variants: [{ label: 'Commercial', options: { direction: 'commercial' } }, { label: 'Tutorial', options: { direction: 'tutorial' } }],
}

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540, gap: 24 },
    text({ id: 'title', text: 'Book a court in two taps.', font: { size: 40, weight: 700 }, fill: theme.ink }),
    card('slot', { width: 400, gap: 12 }, label('t', 'Court 3 · Thursday 7 pm', 18, 600, theme.ink), line(200),
      button('book', 'Book', true, 'Booked'))),
  sequence(reveal('title', { by: 'word' }), reveal('slot'), camera.fit('slot', { maxZoom: 1.4 }), cursor.click('book'), state('book', 'done'), wait(300), camera.reset()),
)
