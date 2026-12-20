// The camera frames one part, then comes back.
import { camera, sequence, wait } from '../../src/author'
import { card, column, film, label, line, rect, row, theme, type Meta } from './kit'

export const meta: Meta = { title: 'Camera', line: 'Frame anything by name. The camera works out where it is and how far to zoom, even after things move.', cue: "camera.fit('rain', { maxZoom: 2 }), camera.reset()" }

const stat = (id: string, k: string, v: string) => card(id, { width: 'fill', pad: 16, gap: 6 }, label('k', k, 13, 600, theme.muted), label('v', v, 28, 700, theme.ink))

export default film(
  column({ align: 'center', justify: 'center', width: 960, height: 540 },
    column({ id: 'dash', kind: 'rect', width: 640, pad: 22, gap: 16, radius: 20, fill: theme.pane },
      label('t', 'Allotment 14', 20, 700, theme.ink),
      row({ width: 'fill', gap: 14 }, stat('sun', 'Sun today', '6.5 h'), stat('rain', 'Rain this week', '18 mm'), stat('soil', 'Soil', '14 °C')),
      card('chart', { width: 'fill', height: 150 }, line(160), rect({ width: 'fill', height: 90, radius: 10, fill: theme.accentSoft })))),
  sequence(wait(500), camera.fit('rain', { maxZoom: 2, pad: 30 }), wait(900), camera.reset()),
)
