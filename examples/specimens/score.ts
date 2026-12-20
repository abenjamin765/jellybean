// A text score: how the words are performed, not just what they say.
import { reveal, sequence, wait } from '../../src/author'
import { column, film, text, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Text score', line: 'A score marks words to stress, rush, rest before or hold after, like directions on a script. The text stays plain text.', cue: "score: [{ at: 'today.', cues: ['rest', 'stress'] }]" }

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    text({ id: 'title', text: 'Start small. Start today.', font: { size: 56, weight: 700 }, fill: theme.ink,
      score: [{ at: ['Start', 'small.'], cues: ['rush'] }, { at: 'Start#2', cues: ['rest'], ms: 500 }, { at: 'today.', cues: ['rest', 'stress'], ms: 260 }] })),
  sequence(wait(300), reveal('title', { by: 'word' })),
)
