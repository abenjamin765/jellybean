// Transparent output: no background, so the film sits on any page or in a video editor's timeline.
//   pnpm export examples/embed/transparent.ts --webm --mov --webp
import { column, cursor, production, reveal, sequence, state, type, wait } from '../../src/author'
import { INTER, SearchBar } from '../../src/props'

const search = SearchBar({ id: 'search', placeholder: 'Search your files' })

export default production({
  size: [800, 240],
  fonts: INTER,
  background: 'none', // transparent: PNG, WebP, WebM (VP9 alpha), MOV (ProRes 4444) and the player keep alpha
  stage: column({ align: 'center', justify: 'center', width: 800, height: 240 }, search),
  script: sequence(
    reveal(search, { from: 'below' }),
    cursor.click(search.field),
    state(search, 'focused'),
    type(search.query, 'quarterly report'),
    wait(800),
  ),
})
