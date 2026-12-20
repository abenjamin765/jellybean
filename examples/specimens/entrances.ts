// The three entrances: from below, fade and scale.
import { reveal, sequence, stagger, wait } from '../../src/author'
import { card, column, film, label, line, row, type Meta } from './kit'

export const meta: Meta = { title: 'Entrances', line: 'Anything can come in from below, fade in or scale up. Nothing is on screen until its reveal.', cue: "reveal(card, { from: 'below' | 'fade' | 'scale' })" }

const tile = (id: string, s: string) => card(id, { width: 220, height: 200, justify: 'end' }, label('l', s, 22, 700), line(140), line(100))

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    row({ gap: 28 }, tile('below', 'Below'), tile('fade', 'Fade'), tile('scale', 'Scale'))),
  sequence(wait(300), stagger(500, [reveal('below', { from: 'below' }), reveal('fade', { from: 'fade' }), reveal('scale', { from: 'scale' })])),
)
