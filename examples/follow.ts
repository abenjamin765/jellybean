// H03 "Follow the object": one order travels through four representations — a summary card, its
// detail view, a row in the Shipped list, and a notification on a second device — and never
// stops being the same thing on screen.
//
// Every piece of copy is an exposed parameter (defaults below) and every colour is a theme token, so
// the same production can be re-branded and re-themed from JSON: see examples/brands/*.json (hero 05).
import { camera, column, cursor, group, morph, parallel, production, reveal, row, sequence, stagger, state, text, wait } from '../src/author'
import { AppWindow, Headline, INTER, Notice, OrderCard, Phone, ShipRow, theme } from '../src/props'
import { p } from '../src/params'

const copy = {
  headline: 'Follow the object.', app: 'Orders', order: '#4821', customer: 'Maya Chen', first: 'Maya',
  item1: 'Linen overshirt', price1: '$84.00', item2: 'Canvas tote', price2: '$32.00', shipping: '$12.00', total: '$128.00',
  eta: 'Thursday', date: 'Thursday, December 19',
}
const params = Object.fromEntries(Object.entries(copy).map(([k, v]) => [k, { type: 'string' as const, default: v }]))

const card = OrderCard({
  id: 'card', number: p('order'), customer: p('customer'), total: p('total'), widths: [370, 400, 380],
  items: [{ name: p('item1'), price: p('price1') }, { name: p('item2'), price: p('price2') }, { name: 'Shipping', price: p('shipping') }],
  shippedNote: 'Shipped to {{first}} · arrives {{eta}}',
})
const shipped = ShipRow({ id: 'r4821', number: p('order'), sub: '{{customer}} · shipped just now', hidden: true })
const notice = Notice({ id: 'n4821', title: 'Order {{order}} shipped', body: '{{first}} · arrives {{eta}}', hidden: true })
const label = (s: string) => text({ text: s, font: { size: 12, weight: 600 }, fill: theme.muted })

const desk = AppWindow({ id: 'desk', title: p('app'), width: 760, height: 520 },
  row({ id: 'board', width: 'fill', pad: 22, gap: 22 },
    column({ id: 'todo', width: 400, gap: 12 }, label('TO FULFIL'), card),
    column({ id: 'done', width: 'fill', gap: 12 }, label('SHIPPED'),
      column({ id: 'list', width: 'fill', gap: 8 },
        shipped,
        ShipRow({ id: 'r4817', number: '#4817', sub: 'Leo Park · yesterday', tint: '#cfe3ff' }),
        ShipRow({ id: 'r4809', number: '#4809', sub: 'Ana Ruiz · Monday', tint: '#d9f2df' })))))
const phone = Phone({ id: 'phone' },
  group({ width: 'fill', height: 36 }),
  text({ text: p('date'), font: { size: 12, weight: 500 }, fill: theme.muted }),
  notice,
  Notice({ id: 'n-older', title: 'Weekly summary', body: '38 orders this week', tint: '#cfe3ff' }))

const headline = Headline({ id: 'headline', text: p('headline'), size: 44 })

export default production({
  size: [1280, 720], fps: 60, background: theme.canvas, fonts: INTER, tail: 1000, params,
  stage: column({ align: 'center', gap: 26, pad: [40, 0, 0, 0] }, headline, row({ gap: 48, align: 'center' }, desk, phone)),
  script: sequence(
    wait(250),
    reveal(headline, { by: 'word', stagger: 80 }),
    stagger(160, [reveal(desk, { from: 'scale' }), reveal(phone)]),
    camera.fit(desk, { maxZoom: 1.25, pad: 28 }),
    cursor.click(card.summary),
    state(card, 'expanded'),
    wait(250),
    cursor.click(card.fulfill),
    state(card, 'fulfilled'),
    wait(350),
    cursor.drag(card, shipped, { carry: true, duration: 1100 }),
    wait(450),
    parallel(camera.fit(phone, { maxZoom: 1.3, pad: 28, duration: 1300 }), morph(shipped, notice, { duration: 1300 })),
    wait(700),
    camera.reset({ duration: 1200 }),
  ),
})
