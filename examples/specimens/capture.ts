// Product capture: an invented web page (capture/page.html) captured into editable props, then directed.
//   pnpm capture examples/specimens/capture/page.html --out examples/specimens/capture/spec --component list=.list
//   pnpm generate examples/specimens/capture/spec/spec.json --product Larkspur --out examples/specimens/capture/lib
// One hand edit after generating: the rows' measured gaps are 5 px shorter, so the author names never overflow
// by a fraction of a pixel where our text metrics and the browser's differ.
import { cursor, reveal, sequence, set, state, wait } from '../../src/author'
import { List, TOKENS } from './capture/lib/props'
import { column, film, type Meta } from './kit'

export const meta: Meta = { title: 'Product capture', line: 'Point it at a page and it measures the UI into ordinary, editable props, with hover and pressed states read from the real CSS.', cue: 'pnpm capture page.html → pnpm generate spec.json' }

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 }, List({ id: 'list' })),
  sequence(
    reveal('list', { from: 'below' }),
    cursor.move('list.list.item-2'), state('list.list.item-2', 'hover', { duration: 150 }), wait(300),
    set('list.list.item-2', 'fill', '#f6f0e4', { duration: 150 }),
    cursor.click('list.add-a-book'), state('list.add-a-book', 'pressed', { duration: 120 }), wait(500),
  ),
  { background: TOKENS.page },
)
