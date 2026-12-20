// A screen-space caption stays put while the camera moves through the scene.
import { camera, hide, parallel, reveal, sequence, state, wait } from '../../src/author'
import { card, column, film, group, label, line, row, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Screen layer', line: 'Mark a layer screen: true and it sits on the glass, over the camera. Captions and step lists stay still while the scene moves.', cue: "column({ screen: true, … }, caption)" }

const panel = (id: string, s: string, tint: string) => card(id, { width: 240, height: 260, fill: tint }, label('t', s, 20, 700, theme.ink), line(150), line(110))
const caption = column({ id: 'cap', screen: true, x: 0, y: 440, width: 960, align: 'center' },
  column({ id: 'pill', kind: 'rect', pad: [10, 18, 10, 18], radius: 22, fill: theme.ink, states: { two: { '': { fill: theme.accent } } } },
    group({ id: 'words', width: 300, height: 20 },
      label('one', 'Step 1 · Choose a plot', 15, 600, theme.onAccent),
      label('two', 'Step 2 · Plant in rows', 15, 600, theme.onAccent))))

export default film(
  group({ width: 960, height: 540 },
    row({ id: 'world', x: 60, y: 120, gap: 40 }, panel('p1', 'Choose a plot', '#c8f0d8'), panel('p2', 'Plant in rows', '#ffd9a8'), panel('p3', 'Water weekly', '#c9d7ff')),
    caption),
  sequence(reveal('cap', { from: 'below' }), camera.fit('p1', { maxZoom: 1.6, pad: 30 }), wait(700),
    parallel(camera.fit('p2', { maxZoom: 1.6, pad: 30 }), reveal('cap.pill.words.two', { from: 'fade' }), state('cap.pill', 'two'), hide('cap.pill.words.one', { duration: 300 })),
    wait(700), camera.reset()),
)
