// Hero 04 "The impossible interface": things no real app can do, performed as if they were ordinary.
// A word falls out of the headline into the app's command field; the Upgrade button grows into the whole
// pricing page; a plan card is pulled out through the window's edge and lands on the desktop as a widget.
import { camera, column, cursor, group, morph, parallel, production, rect, reveal, row, sequence, state, text, wait } from '../src/author'
import { AppWindow, Headline, INTER, theme } from '../src/props'
import type { Node } from '../src/model'

const label = (id: string, s: string, size: number, weight = 500, fill: string = theme.body) => text({ id, text: s, font: { size, weight }, fill })

const plan = (id: string, name: string, price: string, perks: string[], accent = false, o: { hidden?: boolean; width?: number | 'fill' } = {}): Node =>
  column({ id, kind: 'rect', width: o.width ?? 'fill', pad: 18, gap: 10, radius: 16, fill: accent ? theme.accent : theme.surface, stroke: accent ? undefined : theme.divider, strokeWidth: 1, hidden: o.hidden },
    label('name', name, 14, 600, accent ? theme.onAccent : theme.muted),
    label('price', price, 28, 700, accent ? theme.onAccent : theme.ink),
    ...perks.map((p, i) => label(`perk${i}`, `✓ ${p}`, 13, 500, accent ? theme.onAccent : theme.body)))

const command = row({ id: 'cmd', kind: 'rect', width: 'fill', height: 44, pad: [0, 14, 0, 14], gap: 10, align: 'center', radius: 12, fill: theme.well, stroke: theme.line, strokeWidth: 1 },
  label('slash', '⌘K', 13, 600, theme.muted),
  label('placeholder', 'Make everything…', 15, 500, theme.muted),
  label('word', 'faster.', 15, 700, theme.accent))
const home = column({ id: 'home', width: 'fill', gap: 12 },
  rect({ width: 'fill', height: 70, radius: 12, fill: theme.well }),
  row({ width: 'fill', gap: 12 }, rect({ width: 'fill', height: 90, radius: 12, fill: theme.well }), rect({ width: 'fill', height: 90, radius: 12, fill: theme.well })))
const footer = row({ id: 'footer', width: 'fill', align: 'center' }, group({ width: 'fill', height: 1 }),
  column({ id: 'upgrade', kind: 'rect', pad: [11, 18, 11, 18], radius: 10, fill: theme.accent }, label('label', 'Upgrade', 14, 600, theme.onAccent)))
const pricing = column({ id: 'pricing', kind: 'rect', width: 'fill', pad: 18, gap: 14, radius: 14, fill: theme.accentSoft, hidden: true },
  label('title', 'Choose a plan', 18, 700, theme.ink),
  row({ width: 'fill', gap: 12 }, plan('free', 'Starter', '$0', ['3 projects', 'Community help']), plan('pro', 'Pro', '$12', ['Unlimited projects', 'Priority help'], true)))

export const win = AppWindow({ id: 'app', title: 'Workspace', width: 620, height: 400 },
  column({ id: 'main', width: 'fill', pad: 18, gap: 14, states: { plans: { home: { hidden: true } } } }, command, home, pricing, footer))
export const widget = plan('widget', 'Pro', '$12', ['Unlimited projects', 'Priority help'], true, { hidden: true, width: 200 })
export const headline = Headline({ id: 'headline', text: 'Make every click faster.', size: 40 })

export const stage = column({ align: 'center', gap: 30, pad: [48, 0, 0, 0] }, headline, row({ id: 'desk', gap: 40, align: 'center' }, win, widget))

export default production({
  size: [1280, 720], fps: 60, background: theme.canvas, fonts: INTER, tail: 900,
  stage,
  script: sequence(
    wait(200),
    reveal(headline, { by: 'word', stagger: 70 }),
    reveal(win, { from: 'scale' }),
    wait(300),
    // 1. the last word of the headline drops into the command field
    morph('headline.w3', 'cmd.word', { duration: 1000 }),
    wait(300),
    // 2. the button becomes the page
    cursor.click('upgrade'),
    parallel(state('main', 'plans', { duration: 900 }), morph('upgrade', 'pricing', { duration: 900 })),
    wait(400),
    // 3. a plan is pulled out through the window's edge and lands on the desktop; the camera keeps both in frame
    parallel(cursor.drag('pro', 'widget', { carry: true, duration: 1200 }), camera.fit(['app', 'widget'], { pad: 40, duration: 1200 })),
    wait(800),
    camera.reset({ duration: 1000 }),
  ),
})
