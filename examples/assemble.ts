// Hero 01 "The interface assembles itself": a tray of raw blocks flies into an empty app frame. Each block
// becomes the component in its slot (sidebar, header, three metrics, a chart) while the layout makes room for
// every arrival at once; then the data arrives: bars grow, numbers type in.
import { camera, column, cursor, group, morph, parallel, production, reveal, row, sequence, stagger, state, text, type, wait } from '../src/author'
import { AppWindow, BarChart, Block, Headline, INTER, SideNav, StatCard, theme } from '../src/props'

const blocks = {
  nav: Block({ id: 'p-nav', width: 54, height: 96 }),
  head: Block({ id: 'p-head', width: 130, height: 18 }),
  s0: Block({ id: 'p-s0', width: 64, height: 40 }), s1: Block({ id: 'p-s1', width: 64, height: 40 }), s2: Block({ id: 'p-s2', width: 64, height: 40 }),
  chart: Block({ id: 'p-chart', width: 130, height: 70 }),
}
const tray = column({ id: 'tray', kind: 'rect', width: 250, pad: 18, gap: 12, radius: 18, fill: theme.surface, stroke: theme.divider, strokeWidth: 1, states: { gone: { '': { hidden: true } } } },
  text({ text: 'PARTS', font: { size: 11, weight: 600 }, fill: theme.muted }),
  row({ gap: 12, align: 'start' }, blocks.nav, column({ gap: 12 }, blocks.head, row({ gap: 8 }, blocks.s0, blocks.s1), blocks.s2)),
  blocks.chart)

const stats = [StatCard({ id: 'mrr', label: 'Revenue', hidden: true }), StatCard({ id: 'users', label: 'Active users', hidden: true }), StatCard({ id: 'churn', label: 'Churn', hidden: true })]
const chart = BarChart({ id: 'chart', title: 'Weekly revenue', values: [0.35, 0.5, 0.42, 0.62, 0.58, 0.8, 0.95], height: 170, hidden: true })
const header = row({ id: 'header', width: 'fill', align: 'center', hidden: true },
  text({ text: 'Overview', font: { size: 20, weight: 700 }, fill: theme.ink }), group({ width: 'fill', height: 1 }),
  text({ text: 'This week', font: { size: 12, weight: 500 }, fill: theme.muted }))
const nav = SideNav({ id: 'nav', items: ['Overview', 'Customers', 'Billing', 'Settings'], hidden: true })

const win = AppWindow({ id: 'app', title: 'Analytics', width: 720, height: 460 },
  row({ id: 'body', width: 'fill', pad: 18, gap: 18 },
    nav,
    column({ id: 'main', width: 'fill', gap: 14 }, header, row({ id: 'stats', width: 'fill', gap: 12 }, ...stats), chart)))

const headline = Headline({ id: 'headline', text: 'Interfaces that build themselves.', size: 40 })

export default production({
  size: [1280, 720], fps: 60, background: theme.canvas, fonts: INTER, tail: 900,
  stage: column({ align: 'center', gap: 28, pad: [44, 0, 0, 0] }, headline, row({ gap: 40, align: 'center' }, tray, win)),
  script: sequence(
    cursor.hide({ duration: 0 }),
    wait(200),
    reveal(headline, { by: 'word', stagger: 70 }),
    stagger(120, [reveal(win, { from: 'scale' }), reveal('tray')]),
    wait(250),
    // every part is in flight at once; the window's layout makes room for each arrival
    stagger(140, [morph(blocks.nav, nav), morph(blocks.head, 'header'), ...stats.map((s, i) => morph(blocks[`s${i}` as 's0'], s)), morph(blocks.chart, chart)].map((m) => ({ ...m, duration: 1000 }))),
    // the empty tray leaves; the window slides to centre and the camera, framing it, follows
    parallel(camera.fit(win, { maxZoom: 1.3, pad: 30, duration: 1000 }), state('tray', 'gone', { duration: 900 })),
    parallel(
      state(chart, 'filled', { duration: 900 }),
      stagger(160, [type(stats[0].value, '$48.2k', { interval: 60 }), type(stats[1].value, '12,840', { interval: 60 }), type(stats[2].value, '1.9%', { interval: 60 })]),
    ),
    wait(900),
    camera.reset({ duration: 1100 }),
  ),
})
