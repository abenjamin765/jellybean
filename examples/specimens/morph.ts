// Shared-element transition: a tile becomes the open card.
import { cursor, hide, morph, parallel, sequence, wait } from '../../src/author'
import { card, column, film, group, label, line, rect, row, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Morph', line: 'One element becomes another across the scene, so the eye never loses it. Position, size, colour and corners all travel.', cue: "morph('tile2', 'detail')" }

const tints = ['#c9d7ff', '#ffd9a8', '#c8f0d8']
const tile = (i: number) => card(`tile${i}`, { width: 180, height: 150, pad: 14, fill: tints[i], justify: 'end' }, label('l', ['Ferns', 'Citrus', 'Herbs'][i], 17, 700, theme.ink))

export default film(
  group({ width: 960, height: 540 },
    row({ id: 'grid', x: 180, y: 195, gap: 20 }, tile(0), tile(1), tile(2)),
    card('detail', { x: 230, y: 80, width: 500, height: 380, pad: 28, gap: 14, fill: tints[1], hidden: true },
      label('t', 'Citrus', 32, 700, theme.ink), line(260), line(320), line(200), rect({ width: 'fill', height: 120, radius: 14, fill: '#ffffff88' }))),
  sequence(wait(400), cursor.click('tile1'), parallel(morph('tile1', 'detail', { duration: 900 }), hide('tile0', { duration: 400 }), hide('tile2', { duration: 400 })), wait(600)),
)
