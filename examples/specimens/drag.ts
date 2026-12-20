// Drag a card from one column to another; it becomes the card it lands as.
import { cursor, sequence, wait } from '../../src/author'
import { card, column, film, label, line, row, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Drag', line: 'The cursor picks something up and carries it. On the way it turns into what it becomes where it lands.', cue: "cursor.drag('todo.c1', 'done.c1', { carry: true })" }

const task = (id: string, s: string, hidden = false, done = false) =>
  card(id, { width: 'fill', pad: 14, gap: 8, hidden, ...(done && { fill: theme.successSoft }) }, label('l', s, 15, 600, done ? theme.success : theme.ink), line(120))
const lane = (id: string, title: string, ...cards: ReturnType<typeof task>[]) =>
  column({ id, kind: 'rect', width: 260, height: 340, pad: 16, gap: 12, radius: 18, fill: theme.well }, label('t', title, 13, 700, theme.muted), ...cards)

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    row({ gap: 24 },
      lane('todo', 'TO DO', task('c1', 'Repaint the gate'), task('c2', 'Fix the latch')),
      lane('done', 'DONE', task('c1', 'Repaint the gate', true, true), task('c0', 'Clear the gutters', false, true)))),
  sequence(wait(400), cursor.drag('todo.c1', 'done.c1', { carry: true, duration: 1200 }), wait(500)),
)
