// H03: one object, many forms. An order card expands into its detail view, the cursor fulfils it,
// and it becomes a confirmation. Every state change is a relayout the compiler interpolates.
import { camera, column, cursor, parallel, production, reveal, sequence, state, wait } from '../src/author'
import { Headline, INTER, OrderCard } from '../src/props'

const headline = Headline({ id: 'headline', text: 'Every order, one card.', size: 52 })
const order = OrderCard({
  id: 'order', number: '#4821', customer: 'Maya Chen', total: '$128.00',
  items: [{ name: 'Linen overshirt', price: '$84.00' }, { name: 'Canvas tote', price: '$32.00' }, { name: 'Shipping', price: '$12.00' }],
})

export default production({
  size: [1280, 720], fps: 60, background: '#eef0f5', fonts: INTER,
  stage: column({ align: 'center', gap: 36, pad: [84, 0, 0, 0] }, headline, order),
  script: sequence(
    wait(300),
    reveal(headline, { by: 'word', stagger: 80 }),
    reveal(order, { from: 'scale' }),
    cursor.click(order.summary),
    parallel(state(order, 'expanded'), camera.fit(order, { maxZoom: 1.3, pad: 40 })),
    wait(500),
    cursor.click(order.fulfill),
    state(order, 'fulfilled'),
    wait(400),
    camera.reset(),
  ),
})
