// The getting-started example (docs/getting-started.md): a headline, a search box, one typed query.
import { camera, column, cursor, production, reveal, sequence, state, type, wait } from '../src/author'
import { Headline, INTER, SearchBar, theme } from '../src/props'

const title = Headline({ id: 'title', text: 'Find anything.' })
const search = SearchBar({ id: 'search', placeholder: 'Search your files' })

export default production({
  size: [1280, 720],
  fonts: INTER,
  background: theme.canvas,
  stage: column({ align: 'center', justify: 'center', gap: 32 }, title, search),
  script: sequence(
    reveal(title, { by: 'word' }),
    reveal(search, { from: 'below' }),
    cursor.click(search.field),
    state(search, 'focused'),
    type(search.query, 'quarterly report'),
    camera.fit(search, { maxZoom: 1.6 }),
    wait(600),
    camera.reset(),
  ),
})
