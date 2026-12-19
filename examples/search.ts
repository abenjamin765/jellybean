// The reference story (same as docs/baseline.md), authored on our API.
import { camera, column, cursor, production, reveal, sequence, stagger, state, type, wait } from '../src/author'
import { Headline, INTER, Results, SearchBar } from '../src/props'

const headline = Headline({ id: 'headline', text: 'Find anything.' })
const search = SearchBar({ id: 'search', placeholder: 'Search your workspace' })
const results = Results({ id: 'results', items: ['Q3 quarterly report.pdf', 'Quarterly planning — notes', 'Report template'] })

export default production({
  size: [1280, 720], fps: 60, background: '#eef0f5', fonts: INTER,
  stage: column({ align: 'center', gap: 28, pad: [96, 0, 0, 0] }, headline, search, results),
  script: sequence(
    wait(300),
    reveal(headline, { by: 'word', stagger: 90 }),
    reveal(search, { from: 'scale' }),
    cursor.click(search.field),
    state(search, 'focused'),
    type(search.query, 'quarterly report'),
    wait(200),
    stagger(110, [reveal(results, { duration: 420 }), ...results.rows.map((r) => reveal(r, { duration: 380 }))]),
    wait(300),
    camera.fit(results.row(0), { maxZoom: 1.8, pad: 120 }),
    cursor.click(results.row(0)),
    state(results.row(0), 'picked'),
    wait(500),
    camera.reset(),
  ),
})
