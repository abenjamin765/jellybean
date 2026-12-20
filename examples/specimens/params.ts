// Parameters: the same film with different words and colours, bound at compile time.
import { cursor, reveal, sequence, state, wait } from '../../src/author'
import { button, card, column, film, label, line, row, text, theme, type Meta } from './kit'

export const meta: Meta = {
  title: 'Parameters', line: 'Any text or theme colour can be a {{placeholder}}. Bind new values and the text is remeasured and every cue re-aims.', cue: "--params '{ \"shop\": \"Fernhill\", \"accent\": \"#2f7d4f\" }'",
  variants: [
    { label: 'Ferry Lane Bakery', options: {} },
    { label: 'Fernhill Garden Supply', options: { params: { shop: 'Fernhill Garden Supply', item: 'Seed potatoes, 2 kg', accent: '#2f7d4f', accentSoft: '#d9f0e1', canvas: '#eef2ea' } } },
  ],
}

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540, gap: 24 },
    text({ id: 'shop', text: '{{shop}}', font: { size: 40, weight: 700 }, fill: theme.ink }),
    card('order', { width: 420, gap: 12 }, label('item', '{{item}}', 18, 600, theme.ink), line('fill'), line(180),
      button('add', 'Add to basket', true, 'Added'))),
  sequence(reveal('shop', { by: 'word' }), reveal('order', { from: 'below' }), cursor.click('add'), state('add', 'done', { duration: 250 }), wait(500)),
  { params: { shop: { type: 'string', default: 'Ferry Lane Bakery' }, item: { type: 'string', default: 'Rye loaf, sliced' } } },
)
