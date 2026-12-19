// Reference production 3: a design-system case study, "Grove Design System".
// Motion language: an editorial board wider than the frame; the camera travels sideways between sections like
// a reader's eye (documentary pans, no zoom punches, no cursor), screen-space captions name each chapter, a
// component specimen leaves the system and lands in the product, and the film ends on the whole board at once.
// Its own direction (not a preset): unhurried, soft eases, fades.
import { camera, column, group, hide, morph, parallel, production, rect, reveal, row, sequence, stagger, state, text, type, wait } from '../src/author'
import { AppWindow, BarChart, Button, INTER, SideNav, StatCard, theme } from '../src/props'
import type { Node } from '../src/model'

const W = 1280, H = 720, SW = 1120, GAP = 200 // section width, space between sections
const label = (id: string, s: string, size: number, weight = 500, fill: string = theme.body) => text({ id, text: s, font: { size, weight }, fill })
const section = (id: string, i: number, num: string, title: string, ...body: Node[]) =>
  column({ id, x: 80 + i * (SW + GAP), y: 0, width: SW, height: H, justify: 'center', gap: 28 },
    row({ id: 'head', gap: 16, align: 'end' }, label('num', num, 15, 700, theme.accent), label('title', title, 40, 700, theme.ink)),
    ...body)

// 01 Foundations: colour and type
const SWATCHES: [string, string][] = [['Moss', '#2f5d50'], ['Fern', '#5f8f6b'], ['Clay', '#c9774d'], ['Sand', '#e8d9bf'], ['Ink', '#1d1a16'], ['Paper', '#fbf8f2']]
const swatch = (i: number, name: string, hex: string): Node => column({ id: `sw${i}`, gap: 8 },
  rect({ id: 'chip', width: 150, height: 110, radius: 14, fill: hex, stroke: theme.line, strokeWidth: 1 }), label('name', name, 14, 600, theme.ink), label('hex', hex, 12, 500, theme.muted))
const TYPE: [string, number, number][] = [['Display', 44, 700], ['Heading', 28, 700], ['Body', 17, 500], ['Caption', 13, 500]]
const foundations = section('found', 0, '01', 'Foundations',
  row({ id: 'swatches', gap: 22 }, ...SWATCHES.map(([n, h], i) => swatch(i, n, h))),
  row({ id: 'type', gap: 36, align: 'end' }, ...TYPE.map(([n, size, weight], i) => column({ id: `t${i}`, gap: 6 }, label('sample', 'Aa', size, weight, theme.ink), label('spec', `${n} · ${size}`, 12, 500, theme.muted)))))

// 02 Components: specimens, with their states
const toggle = (id: string): Node => group({ id, width: 52, height: 30, states: { on: { track: { fill: theme.accent }, knob: { x: 25 } } } },
  rect({ id: 'track', width: 52, height: 30, radius: 15, fill: theme.line }), rect({ id: 'knob', x: 3, y: 3, width: 24, height: 24, radius: 12, fill: theme.surface }))
const specimen = (id: string, name: string, ...kids: Node[]): Node =>
  column({ id, kind: 'rect', width: 340, height: 220, pad: 22, gap: 18, radius: 18, fill: theme.surface, stroke: theme.divider, strokeWidth: 1 },
    label('name', name, 13, 600, theme.muted), column({ id: 'stage', width: 'fill', height: 120, gap: 14, align: 'center', justify: 'center' }, ...kids))
const stat = StatCard({ id: 'stat', label: 'Revenue', value: '$48.2k' })
const components = section('comp', 1, '02', 'Components',
  row({ id: 'specs', gap: 24 },
    specimen('buttons', 'Button', row({ gap: 12 }, Button({ id: 'b1', label: 'Save' }).node, Button({ id: 'b2', label: 'Cancel', variant: 'secondary' }).node)),
    specimen('toggles', 'Toggle', row({ gap: 18, align: 'center' }, toggle('tg1'), label('tl', 'Weekly digest', 15, 500, theme.body))),
    specimen('cards', 'Metric card', column({ id: 'slot', width: 200 }, stat))))

// 03 In product: the components composed into a real screen
const live = [StatCard({ id: 'live', label: 'Revenue', hidden: true }), StatCard({ id: 'u', label: 'Active users', value: '12,840' }), StatCard({ id: 'ch', label: 'Churn', value: '1.9%' })]
const app = AppWindow({ id: 'app', title: 'Grove · Analytics', width: 820, height: 500 },
  row({ width: 'fill', pad: 18, gap: 18 }, SideNav({ id: 'nav', items: ['Overview', 'Customers', 'Billing'], width: 150 }),
    column({ width: 'fill', gap: 14 }, row({ id: 'stats', width: 'fill', gap: 12 }, ...live), BarChart({ id: 'chart', title: 'Weekly revenue', values: [0.3, 0.45, 0.4, 0.6, 0.55, 0.75, 0.9], height: 160 }))))
const product = section('prod', 2, '03', 'In product', column({ id: 'frame', width: 'fill', align: 'center' }, app))

// chapter captions, fixed to the screen (one node per line: a text node holds one string)
const CAPTIONS = ['Six colours and four sizes carry every surface.', 'Each component is specified once, with its states.', 'The product is assembled from the same parts.', 'Grove: one system, every screen.']
const captions = group({ id: 'cap', screen: true, x: 80, y: H - 76 },
  rect({ id: 'rule', width: 36, height: 3, radius: 1.5, fill: theme.accent }),
  ...CAPTIONS.map((s, i) => text({ id: `c${i}`, y: 14, text: s, font: { size: 20, weight: 500 }, fill: theme.ink })))
const caption = (i: number) => parallel(...CAPTIONS.map((_, j) => j === i ? reveal(`cap.c${j}`, { from: 'fade', duration: 600 }) : j === i - 1 ? hide(`cap.c${j}`, { duration: 400 }) : wait(0)))

export default production({
  size: [W, H], fps: 60, fonts: INTER, tail: 1400, background: theme.canvas,
  direction: { name: 'editorial', tempo: 1.1, ease: 'inOut', reveal: { from: 'fade', stagger: 90 }, hold: 250 },
  theme: { canvas: '#f3efe7', pane: '#fbf8f2', chrome: '#efe9de', chromeText: '#6f675c', frame: '#ddd4c4', divider: '#e4dccd', line: '#d9cfbe', surface: '#fffdf8', well: '#f5efe4',
    ink: '#1d1a16', body: '#3a342c', muted: '#8a8073', accent: '#2f5d50', accentSoft: '#dce8e1', onAccent: '#f6f3ec', shadow: '#3a2a10' },
  stage: group({}, foundations, components, product, captions),
  script: sequence(
    { action: 'cursor', visible: false, duration: 0 },
    camera.fit(['found.head', 'swatches', 'type'], { pad: 90, maxZoom: 1.3, duration: 0 }),
    reveal('found.head', { from: 'fade' }), caption(0),
    stagger(90, SWATCHES.map((_, i) => reveal(`sw${i}`, { from: 'below' }))),
    stagger(110, TYPE.map((_, i) => reveal(`t${i}`, { from: 'fade' }))),
    wait(900),
    // a reader's pan to the next chapter
    parallel(camera.fit(['comp.head', 'specs'], { pad: 90, maxZoom: 1.3, duration: 1800 }), caption(1)),
    stagger(150, [reveal('buttons', { from: 'below' }), reveal('toggles', { from: 'below' }), reveal('cards', { from: 'below' })]),
    state('tg1', 'on', { duration: 400 }),
    wait(700),
    // the specimen leaves the system and the camera follows it into the product
    parallel(camera.fit(['prod.head', 'app'], { pad: 50, maxZoom: 1.3, duration: 1800 }), morph(stat, live[0], { duration: 1800 }), caption(2)),
    type(live[0].value, '$51.7k', { interval: 70 }),
    state('chart', 'filled', { duration: 1000 }),
    wait(800),
    // the whole system at a glance
    parallel(camera.fit(['found', 'comp', 'prod'], { pad: 60, duration: 2200 }), caption(3)),
  ),
})
