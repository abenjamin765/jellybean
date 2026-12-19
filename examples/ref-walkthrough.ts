// Reference production 2: an instructional walkthrough, "Invite a teammate".
// Motion language: the cursor does every step, each target is ringed before it is clicked, a screen-fixed
// step list on the right tracks progress, the camera moves once (into the form, for the typing) and gently.
// Tutorial direction: slower tempo, soft eases, a readable hold after every action. Light palette.
import { camera, column, cursor, group, highlight, parallel, production, rect, reveal, row, sequence, state, text, type, wait } from '../src/author'
import { AppWindow, Button, INTER, SideNav, theme } from '../src/props'
import type { Node } from '../src/model'

const W = 1280, H = 720
const label = (id: string, s: string, size: number, weight = 500, fill: string = theme.body) => text({ id, text: s, font: { size, weight }, fill })

// ---- the app
const member = (id: string, name: string, email: string, role: string, tint: string, hidden = false): Node =>
  row({ id, kind: 'rect', width: 'fill', pad: [10, 12, 10, 12], gap: 12, align: 'center', radius: 12, fill: theme.surface, stroke: theme.divider, strokeWidth: 1, hidden },
    rect({ width: 32, height: 32, radius: 16, fill: tint }),
    column({ gap: 2 }, label('name', name, 14, 600, theme.ink), label('email', email, 12, 500, theme.muted)),
    group({ width: 'fill', height: 1 }), label('role', role, 12, 600, theme.muted))
const chip = (id: string, s: string): Node =>
  column({ id, kind: 'rect', pad: [7, 12, 7, 12], radius: 8, fill: theme.surface, states: { picked: { '': { fill: theme.accent }, label: { fill: theme.onAccent } } } }, label('label', s, 13, 600))
const nav = SideNav({ id: 'nav', items: ['General', 'Billing', 'Team', 'Security'], width: 150 })
const invite = Button({ id: 'invite', label: 'Invite' })
const send = Button({ id: 'send', label: 'Send invite' })
const form = column({ id: 'form', kind: 'rect', width: 'fill', pad: 14, gap: 10, radius: 14, fill: theme.accentSoft, hidden: true },
  label('l-email', 'Email address', 12, 600, theme.muted),
  row({ id: 'field', kind: 'rect', width: 'fill', height: 40, pad: [0, 12, 0, 12], align: 'center', radius: 10, fill: theme.surface, stroke: theme.line, strokeWidth: 1,
        states: { focused: { '': { stroke: theme.accent }, 'input.caret': { opacity: 1 } } } },
    group({ id: 'input', width: 'fill', height: 20 },
      label('placeholder', 'name@company.com', 14, 500, theme.muted), label('query', '', 14, 500, theme.ink),
      rect({ id: 'caret', x: 1, y: 0, width: 2, height: 19, fill: theme.accent, opacity: 0 }))),
  row({ width: 'fill', gap: 8, align: 'center' }, label('l-role', 'Role', 12, 600, theme.muted), group({ width: 6, height: 1 }), chip('viewer', 'Viewer'), chip('editor', 'Editor'), chip('admin', 'Admin'), group({ width: 'fill', height: 1 }), send))
const general = column({ id: 'general', width: 'fill', gap: 12 }, label('title', 'General', 20, 700, theme.ink),
  rect({ width: 'fill', height: 64, radius: 12, fill: theme.well }), rect({ width: 'fill', height: 64, radius: 12, fill: theme.well }), rect({ width: 'fill', height: 64, radius: 12, fill: theme.well }))
const team = column({ id: 'team', width: 'fill', gap: 10, hidden: true },
  row({ width: 'fill', align: 'center' }, label('title', 'Team', 20, 700, theme.ink), group({ width: 'fill', height: 1 }), invite),
  form,
  member('m1', 'Ada Park', 'ada@northwind.co', 'Owner', '#c9d7ff'),
  member('m2', 'Lee Ortiz', 'lee@northwind.co', 'Editor', '#ffd9a8'),
  member('m3', 'Sam Rivera', 'sam@northwind.co', 'Editor · invited', '#c8f0d8', true))
/** A state's visibility map: 'part' shows it, '!part' hides it. */
const show = (...ids: string[]) => Object.fromEntries(ids.map((k) => [k.replace('!', ''), { hidden: k.startsWith('!') }]))
const main = column({ id: 'main', width: 'fill', gap: 14, states: {
  team: show('!general', 'team'), inviting: show('!general', 'team', 'team.form'), sent: show('!general', 'team', '!team.form', 'team.m3') } }, general, team)
const app = AppWindow({ id: 'app', title: 'Northwind · Settings', width: 780, height: 520 }, row({ width: 'fill', pad: 18, gap: 18 }, nav, main))

// ---- the guide (screen space: it stays put while the camera moves)
const STEPS = ['Open Team settings', 'Click Invite', 'Enter their email and role', 'Send the invite']
const step = (i: number, s: string): Node =>
  row({ id: `s${i}`, gap: 12, align: 'center', states: {
      active: { dot: { fill: theme.accent }, 'dot.n': { fill: theme.onAccent }, label: { fill: theme.ink } },
      done: { dot: { fill: theme.success }, 'dot.n': { fill: theme.onAccent }, label: { fill: theme.muted } } } },
    column({ id: 'dot', kind: 'rect', width: 28, height: 28, radius: 14, fill: theme.divider, align: 'center', justify: 'center' }, label('n', String(i + 1), 13, 700, theme.muted)),
    label('label', s, 15, 600, theme.muted))
const guide = column({ id: 'guide', screen: true, x: 900, y: 0, width: 350, height: H, justify: 'center' },
  column({ id: 'card', kind: 'rect', width: 'fill', pad: 22, gap: 16, radius: 18, fill: theme.surface, shadow: { y: 10, blur: 30, color: theme.shadow, opacity: 0.08 } },
    column({ gap: 4 }, label('title', 'Invite a teammate', 20, 700, theme.ink), label('sub', '4 steps · about a minute', 13, 500, theme.muted)),
    ...STEPS.map((s, i) => step(i, s))))
const s = (i: number) => `guide.card.s${i}`

/** One step of the lesson: light up its line in the guide, do it, tick it off. */
const lesson = (i: number, ...body: Parameters<typeof sequence>) => sequence(state(s(i), 'active', { duration: 250 }), ...body, state(s(i), 'done', { duration: 250 }))
/** Ring a control, click it, drop the ring. */
const press = (t: string) => sequence(highlight(t), cursor.click(t), highlight(t, { on: false }))

export default production({
  size: [W, H], fps: 60, fonts: INTER, tail: 1000, direction: 'tutorial', background: theme.canvas,
  // Portrait (Stories, Reels): the app on top, the guide underneath; same script, the camera re-aims by itself
  layouts: {
    portrait: { size: [1080, 1920], nodes: {
      world: { width: 1080, height: 1180 }, 'world.app': { width: 960, height: 760 },
      guide: { x: 90, y: 1180, width: 900, height: 700, layout: { justify: 'start' } },
      'guide.card.title': { font: { size: 30 } }, 'guide.card.sub': { font: { size: 18 } },
      ...Object.fromEntries(STEPS.map((_, i) => [`guide.card.s${i}.label`, { font: { size: 22 } }])),
    } },
  },
  stage: group({}, column({ id: 'world', x: 0, y: 0, width: 900, height: H, align: 'center', justify: 'center' }, app), guide),
  script: sequence(
    parallel(reveal(app, { from: 'fade' }), reveal('guide.card', { from: 'fade' })),
    wait(300),
    lesson(0, press(nav.item(2)), parallel(state(nav, 'at2'), state('main', 'team'))),
    lesson(1, press(invite.id), state('main', 'inviting')),
    lesson(2,
      camera.fit('form', { maxZoom: 1.45, pad: 30, area: 'world', duration: 900 }), // frame inside the app's half, clear of the guide
      cursor.click('form.field'), state('form.field', 'focused', { duration: 150 }),
      type('form.field.input.query', 'sam@northwind.co', { interval: 70 }),
      cursor.click('editor'), state('editor', 'picked', { duration: 200 })),
    lesson(3, press(send.id), parallel(state('main', 'sent'), camera.reset({ duration: 1000 }))),
    wait(600),
  ),
})
