// The text score: a headline revealed with emphasis, then a recruiter's message typed with a human cadence
// (a hesitation, a burst, a deliberate word, a read-through before send). Without the scores, the same film
// plays with an even stagger and steady typing; the words are the same plain text either way.
import { column, cursor, group, production, rect, reveal, row, sequence, text, type, wait } from '../src/author'
import { INTER, theme } from '../src/props'

const headline = text({ id: 'head', text: 'Hear back from recruiters, fast.', font: { size: 48, weight: 700 }, fill: theme.ink,
  score: [
    { at: 'Hear', cues: ['stress'] },
    { at: ['back', 'recruiters,'], cues: ['rush'] },
    { at: 'fast.', cues: ['rest', 'stress'], ms: 380 },
  ] })

const message = 'Hi Maya, thanks for applying! Your portfolio stood out to the team. Are you free for a quick call this week?'
const composer = column({ id: 'composer', kind: 'rect', width: 440, pad: 14, gap: 12, fill: theme.surface, radius: 14, stroke: theme.line, strokeWidth: 1 },
  text({ text: 'Message Maya', font: { size: 13, weight: 600 }, fill: theme.muted }),
  group({ id: 'input', width: 412 },
    text({ id: 'query', text: '', width: 412, font: { size: 16, lineHeight: 1.45 }, fill: theme.ink }),
    rect({ id: 'caret', x: 1, y: 2, width: 2, height: 19, fill: theme.accent })),
  row({ width: 'fill', justify: 'end' }, column({ id: 'send', kind: 'rect', pad: [8, 18, 8, 18], radius: 18, fill: theme.accent },
    text({ text: 'Send', font: { size: 14, weight: 600 }, fill: theme.onAccent }))))

export default production({
  size: [1280, 720], fonts: INTER, background: theme.canvas, tail: 700,
  stage: column({ align: 'center', justify: 'center', gap: 40 }, headline, composer),
  script: sequence(
    reveal('head', { by: 'word' }),
    reveal('composer', { from: 'below' }),
    type('composer.input.query', message, { interval: 42, score: [
      { at: 'Your', cues: ['rest'], ms: 650 }, //        thinks before the compliment
      { at: ['stood', 'team.'], cues: ['rush'] }, //     then it comes out in a burst
      { at: 'quick', cues: ['stress'] }, //             a careful word
      { at: 'week?', cues: ['hold'], ms: 900 }, //      reads it over before sending
    ] }),
    cursor.click('composer.send'),
    wait(300),
  ),
})
