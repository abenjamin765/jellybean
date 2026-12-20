// One film, two frames: the same script for landscape and portrait.
import { camera, cursor, sequence, state, wait } from '../../src/author'
import { button, card, column, film, label, line, row, theme, type Meta } from './kit'

export const meta: Meta = {
  title: 'Layout variants', line: 'One script, several frame sizes. Name the nodes that change for portrait; the cursor and camera re-aim on their own.', cue: "layouts: { portrait: { size: [540, 960], nodes: { … } } }",
  variants: [{ label: 'Landscape', options: {} }, { label: 'Portrait', options: { layout: 'portrait' } }],
}

export default film(
  column({ id: 'stage', align: 'center', justify: 'center', width: 960, height: 540 },
    row({ id: 'pair', gap: 24, align: 'center' },
      card('cover', { width: 300, height: 220, fill: '#ffd9a8', justify: 'end' }, label('t', 'Sourdough, slowly', 22, 700, theme.ink)),
      card('info', { width: 300, gap: 12 }, line('fill'), line('fill'), line(160),
        button('save', 'Save recipe', true, 'Saved')))),
  sequence(wait(400), camera.fit('info', { maxZoom: 1.5, pad: 40 }), cursor.click('save'), state('save', 'done', { duration: 300 }), wait(500), camera.reset()),
  { layouts: { portrait: { size: [540, 960], nodes: { stage: { width: 540, height: 960 }, pair: { layout: { dir: 'column' } } } } } },
)
