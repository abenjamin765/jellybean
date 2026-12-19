// H03 "Follow the object": one order travels through four representations — a summary card, its
// detail view, a row in the Shipped list, and a notification on a second device — and never
// stops being the same thing on screen.
import { camera, column, cursor, group, morph, parallel, production, reveal, row, sequence, stagger, state, text, wait } from '../src/author'
import { AppWindow, Headline, INTER, Notice, OrderCard, Phone, ShipRow, theme } from '../src/props'

const card = OrderCard({
  id: 'card', number: '#4821', customer: 'Maya Chen', total: '$128.00', widths: [370, 400, 380],
  items: [{ name: 'Linen overshirt', price: '$84.00' }, { name: 'Canvas tote', price: '$32.00' }, { name: 'Shipping', price: '$12.00' }],
})
const shipped = ShipRow({ id: 'r4821', number: '#4821', sub: 'Maya Chen · shipped just now', hidden: true })
const notice = Notice({ id: 'n4821', title: 'Order #4821 shipped', body: 'Maya · arrives Thursday', hidden: true })
const label = (s: string) => text({ text: s, font: { size: 12, weight: 600 }, fill: theme.muted })

const desk = AppWindow({ id: 'desk', title: 'Orders', width: 760, height: 520 },
  row({ id: 'board', width: 'fill', pad: 22, gap: 22 },
    column({ id: 'todo', width: 400, gap: 12 }, label('TO FULFIL'), card),
    column({ id: 'done', width: 'fill', gap: 12 }, label('SHIPPED'),
      column({ id: 'list', width: 'fill', gap: 8 },
        shipped,
        ShipRow({ id: 'r4817', number: '#4817', sub: 'Leo Park · yesterday', tint: '#cfe3ff' }),
        ShipRow({ id: 'r4809', number: '#4809', sub: 'Ana Ruiz · Monday', tint: '#d9f2df' })))))
const phone = Phone({ id: 'phone' },
  group({ width: 'fill', height: 36 }),
  text({ text: 'Thursday, December 19', font: { size: 12, weight: 500 }, fill: theme.muted }),
  notice,
  Notice({ id: 'n-older', title: 'Weekly summary', body: '38 orders this week', tint: '#cfe3ff' }))

const headline = Headline({ id: 'headline', text: 'Follow the object.', size: 44 })

export default production({
  size: [1280, 720], fps: 60, background: '#eceef4', fonts: INTER, tail: 1000,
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
