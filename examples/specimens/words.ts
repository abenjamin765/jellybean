// Reveal a headline word by word.
import { reveal, sequence, wait } from '../../src/author'
import { column, film, text, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Word reveal', line: 'A headline arrives one word at a time. The words stay real text, so every frame is searchable and selectable in SVG.', cue: "reveal('title', { by: 'word' })" }

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    text({ id: 'title', text: 'Every week, a little lighter.', font: { size: 52, weight: 700 }, fill: theme.ink })),
  sequence(wait(300), reveal('title', { by: 'word' })),
)
