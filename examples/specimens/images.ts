// Bundled images: avatars arrive in a stagger.
import { reveal, sequence, stagger, wait } from '../../src/author'
import { Avatar } from '../../src/props'
import { card, column, film, label, row, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Images', line: 'PNG and JPEG images from your project, cropped to cover, contained or rounded into a circle. Export embeds them.', cue: "image({ src: 'img/person-1.png', width: 64, height: 64, radius: 32 })" }

const people = [1, 2, 3, 4].map((i) => Avatar({ id: `p${i}`, src: `examples/specimens/img/person-${i}.png`, size: 72 }))

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    card('team', { width: 420, pad: 24, gap: 18, align: 'center' }, label('t', 'The choir committee', 20, 700, theme.ink), row({ gap: 16 }, ...people))),
  sequence(wait(300), stagger(140, people.map((p) => reveal(p.id!, { from: 'scale' })))),
)
