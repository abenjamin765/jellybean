// Reference production 1: a cinematic software commercial for "Lumen", an analytics product.
// Motion language: no cursor, the camera does the storytelling (tight push-ins that cut between details),
// type cards before and after, dark palette, commercial tempo. The interface is the hero, not the user.
import { camera, column, cursor, group, hide, parallel, production, reveal, row, sequence, stagger, state, text, type, wait } from '../src/author'
import { AppWindow, BarChart, INTER, SearchBar, SideNav, StatCard, theme } from '../src/props'

const W = 1280, H = 720
/** A full-frame layer whose content sits dead centre. Screen layers (title and end cards) ignore the camera. */
const layer = (id: string, screen: boolean, ...kids: Parameters<typeof column>[1][]) => column({ id, screen, x: 0, y: 0, width: W, height: H, align: 'center', justify: 'center', gap: 14 }, ...kids)

const ask = SearchBar({ id: 'ask', placeholder: 'Ask anything about your business…', width: 470 })
const stats = [StatCard({ id: 'rev', label: 'Revenue' }), StatCard({ id: 'growth', label: 'Growth' }), StatCard({ id: 'region', label: 'Top region' })]
const chart = BarChart({ id: 'chart', title: 'Revenue by week', values: [0.3, 0.38, 0.35, 0.5, 0.56, 0.72, 0.98], height: 130 })
const app = AppWindow({ id: 'app', title: 'Lumen', width: 760, height: 500 },
  row({ width: 'fill', pad: 18, gap: 18 },
    SideNav({ id: 'nav', items: ['Ask', 'Reports', 'Alerts', 'Team'], width: 140 }),
    column({ id: 'main', width: 'fill', gap: 14 }, ask, row({ id: 'stats', width: 'fill', gap: 12 }, ...stats), chart)))

const title = layer('title', true, text({ id: 'line', text: 'Every answer, one question away.', font: { size: 54, weight: 700 }, fill: theme.ink }))
const end = layer('end', true,
  row({ id: 'mark', gap: 14, align: 'center' },
    group({ width: 36, height: 36 }, ...[0, 1, 2].map((i) => ({ type: 'rect' as const, x: i * 13, y: 24 - i * 12, width: 10, height: 12 + i * 12, radius: 3, fill: theme.accent }))),
    text({ text: 'Lumen', font: { size: 64, weight: 700 }, fill: theme.ink })),
  text({ id: 'tag', text: 'Answers, not dashboards.', font: { size: 26, weight: 500 }, fill: theme.muted }))

export default production({
  size: [W, H], fps: 60, fonts: INTER, tail: 1200, direction: 'commercial',
  background: theme.canvas,
  theme: { canvas: '#07080c', pane: '#10121a', chrome: '#161925', chromeText: '#9aa1b8', frame: '#232736', divider: '#232736', line: '#2a2f40',
    surface: '#151824', well: '#0e1018', ink: '#f4f5fa', body: '#dfe2ec', muted: '#8990a8', accent: '#ff8a4c', accentSoft: '#3a2218', onAccent: '#1a0c05', shadow: '#000000' },
  stage: group({}, layer('hero', false, app), title, end),
  script: sequence(
    cursor.hide({ duration: 0 }),
    // cold open: the promise, on black
    wait(300),
    reveal('title.line', { by: 'word', stagger: 90 }),
    wait(700),
    // smash to the product, already pushed in on the question
    parallel(hide('title', { duration: 300 }), camera.fit(ask, { maxZoom: 2.4, pad: 24, duration: 0 }), reveal(app, { from: 'fade', duration: 400 })),
    state(ask, 'focused', { duration: 200 }),
    type(ask.query, 'Which region grew fastest?', { interval: 38 }),
    wait(250),
    // cut to the chart as it answers
    parallel(camera.fit(chart, { maxZoom: 2, pad: 20, duration: 650 }), state(chart, 'filled', { duration: 1100 })),
    wait(300),
    // cut to the numbers
    camera.fit('stats', { maxZoom: 2.2, pad: 16, duration: 600 }),
    stagger(140, [type(stats[0].value, '$2.4M', { interval: 55 }), type(stats[1].value, '+38%', { interval: 55 }), type(stats[2].value, 'Nordics', { interval: 55 })]),
    wait(500),
    // pull back to reveal the whole product, then out to the end card
    camera.fit(app, { maxZoom: 1.25, pad: 40, duration: 1100 }),
    wait(600),
    parallel(hide(app, { duration: 500 }), camera.reset({ duration: 700 })),
    reveal('end.mark', { from: 'scale' }),
    reveal('end.tag', { from: 'fade' }),
  ),
})
