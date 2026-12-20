// Type into a search field.
import { cursor, sequence, state, type, wait } from '../../src/author'
import { SearchBar } from '../../src/props'
import { column, film, type Meta } from './kit'

export const meta: Meta = { title: 'Typing', line: 'Type into any text node. The caret follows the text and the placeholder clears on the first key.', cue: "type(search.query, 'tomato seedlings')" }

const search = SearchBar({ id: 'search', placeholder: 'Search the garden shop', width: 560 })

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 }, search),
  sequence(wait(300), cursor.click(search.field), state(search, 'focused', { duration: 200 }), type(search.query, 'tomato seedlings', { interval: 65 })),
)
