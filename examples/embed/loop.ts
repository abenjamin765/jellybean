// A landing-page loop: the 'landing' direction (restrained motion, tight framing, loop: true) eases every
// value back to its start after the tail, so the GIF, WebP, MP4 and player loop with no seam.
//   pnpm export examples/embed/loop.ts --webp --gif --mp4
import { camera, column, cursor, production, reveal, sequence, state, type, wait } from '../../src/author'
import { Headline, INTER, SearchBar, theme } from '../../src/props'

const title = Headline({ id: 'title', text: 'Find anything.' })
const search = SearchBar({ id: 'search', placeholder: 'Search your files' })

export default production({
  size: [960, 540],
  fonts: INTER,
  background: theme.canvas,
  direction: 'landing',
  tail: 900,
  stage: column({ align: 'center', justify: 'center', gap: 28, width: 960, height: 540 }, title, search),
  script: sequence(
    reveal(title, { by: 'word' }),
    reveal(search),
    cursor.click(search.field),
    state(search, 'focused'),
    type(search.query, 'quarterly report'),
    camera.fit(search, { maxZoom: 1.5 }),
    wait(500),
  ),
})
