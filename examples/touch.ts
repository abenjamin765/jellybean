// The touch cursor in a portrait film: a tap (with its ripple) and a long-press.
import { column, cursor, production, sequence, wait } from '../src/author'
import { Button, INTER, Phone, ShipRow, theme } from '../src/props'

const rows = ['A-1042', 'A-1043', 'A-1044'].map((n, i) => ShipRow({ id: `r${i}`, number: n, sub: 'Shipped · arrives Thursday' }))
export default production({
  size: [720, 1280],
  fonts: INTER,
  background: theme.canvas,
  stage: column({ align: 'center', justify: 'center', height: 1280, width: 720 },
    Phone({ id: 'phone', width: 390, height: 780 }, ...rows, Button({ id: 'go', label: 'Track all orders' }))),
  script: sequence(
    cursor.shape('touch'),
    wait(400),
    cursor.click('go'),
    wait(300),
    cursor.click('r1', { hold: 700 }),
  ),
})
