// Live parameters: the player re-binds these in the browser (player.set({ productName, accent }) or
// data-param-product-name / data-param-accent on the embed) and recompiles, so a longer name re-lays-out.
//   pnpm export examples/embed/live.ts --publish
import { column, cursor, production, reveal, sequence, state, type, wait } from '../../src/author'
import { Headline, INTER, SearchBar, theme } from '../../src/props'
import { p } from '../../src/params'

const title = Headline({ id: 'title', text: 'Meet {{productName}}.' })
const search = SearchBar({ id: 'search', placeholder: p('placeholder') })

export default production({
  size: [960, 540],
  fonts: INTER,
  background: theme.canvas,
  direction: 'landing',
  params: {
    productName: { type: 'string', default: 'Orbit', description: 'Product name in the headline' },
    placeholder: { type: 'string', default: 'Search your files', description: 'Search box placeholder' },
  },
  stage: column({ align: 'center', justify: 'center', gap: 28, width: 960, height: 540 }, title, search),
  script: sequence(reveal(title, { by: 'word' }), reveal(search), cursor.click(search.field), state(search, 'focused'), type(search.query, 'quarterly report'), wait(600)),
})
