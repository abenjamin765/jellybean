// "JellyBean — Everything, at once": a fast 30-second showcase. Nine interface components, one scene, one script,
// cut to a 140 BPM score that is made of the components' own sounds.
// Render: pnpm export examples/commercial/flex.ts --mp4 --depth --fps 30 --out out/flex
//
// The nine components sit on one 3×3 board. The camera cuts and whips between them, one bar each; then it pulls back
// to show them all moving at once, tilts the board into depth, and lands on the end card.
import { camera, column, cursor, group, hide, morph, parallel, path, production, rect, reveal, row, selection, sequence, set, sound, state, text, type, wait, withSound } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Node, Sound } from '../../src/model'

const W = 1920, H = 1080
const C = {
  stage: '#0d0c12', panel: '#17161f', raised: '#211f2b', ink: '#f5f3fa', muted: '#8d8a9c', line: '#2c2a38',
  coral: '#ff5c45', lime: '#c6f432', violet: '#8b7bff', cyan: '#3fd0e0', amber: '#ffb43d',
}
const T = (id: string, s: string, size: number, weight = 500, fill = C.ink, o: Partial<Node> = {}) =>
  text({ id, text: s, font: { size, weight, letterSpacing: size >= 36 ? -size * 0.03 : 0 }, fill, ...o })
const fill = () => group({ width: 'fill', height: 1 })

// ---- the board --------------------------------------------------------------------------------------------
const CW = 600, CH = 380, GAP = 40
const cell = (id: string, i: number, ...kids: Node[]) =>
  column({ id, kind: 'rect', x: (i % 3) * (CW + GAP), y: Math.floor(i / 3) * (CH + GAP), width: CW, height: CH, pad: 30, gap: 16, radius: 28, fill: C.panel, clip: true }, ...kids)
const label = (s: string) => T('tag', s.toUpperCase(), 13, 700, C.muted, { font: { size: 13, weight: 700, letterSpacing: 1.6 } })

// 1 search
const search = cell('search', 0, label('Search'),
  row({ id: 'field', kind: 'rect', width: 'fill', height: 60, pad: [0, 20, 0, 20], gap: 12, align: 'center', radius: 16, fill: C.raised, stroke: C.line, strokeWidth: 2,
    states: { focus: { '': { stroke: C.violet }, 'input.caret': { opacity: 1 } } } },
    path({ d: 'M8 14.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z M12.8 12.8 17 17', width: 18, height: 18, stroke: C.muted, strokeWidth: 2.2 }),
    group({ id: 'input', width: 'fill', height: 28 },
      T('placeholder', 'Search components', 21, 500, C.muted), T('query', '', 21, 600),
      rect({ id: 'caret', x: 1, y: 1, width: 2.5, height: 26, fill: C.violet, opacity: 0 }))),
  column({ id: 'results', width: 'fill', gap: 6 },
    ...['Motion tokens', 'Motion paths', 'Motion presets'].map((s, i) => row({ id: `r${i}`, kind: 'rect', width: 'fill', pad: [13, 16, 13, 16], gap: 12, align: 'center', radius: 12, fill: C.panel, opacity: 0,
      states: { picked: { '': { fill: `${C.violet}33` }, label: { fill: C.violet } } } },
      rect({ width: 10, height: 10, radius: 5, fill: [C.violet, C.cyan, C.amber][i] }), T('label', s, 19, 600)))))

// 2 toggles
const toggle = (id: string, s: string, tint: string) => row({ id, width: 'fill', align: 'center', gap: 16,
  states: { on: { track: { fill: tint }, 'track.knob': { x: 34, fill: C.stage } } } },
  T('label', s, 22, 600), fill(),
  rect({ id: 'track', width: 68, height: 38, radius: 19, fill: C.line }, rect({ id: 'knob', x: 5, y: 5, width: 28, height: 28, radius: 14, fill: C.ink })))
const toggles = cell('toggles', 1, label('Settings'), group({ width: 1, height: 6 }),
  column({ id: 'list', width: 'fill', gap: 30 }, toggle('t0', 'Reduce motion', C.lime), toggle('t1', 'Sound effects', C.cyan), toggle('t2', 'Live preview', C.coral)))

// 3 chart
const VALUES = [0.32, 0.45, 0.38, 0.6, 0.52, 0.78, 1], ALT = [0.7, 0.5, 0.85, 0.4, 0.95, 0.6, 0.8], BH = 170
const chart = cell('chart', 2, row({ width: 'fill', align: 'center' }, label('Revenue'), fill(), T('stat', '', 40, 700, C.lime)),
  row({ id: 'bars', width: 'fill', height: BH, gap: 12, align: 'end',
    states: { filled: Object.fromEntries(VALUES.map((v, i) => [`b${i}`, { height: Math.round(v * BH) }])), alt: Object.fromEntries(ALT.map((v, i) => [`b${i}`, { height: Math.round(v * BH) }])) } },
    ...VALUES.map((_, i) => rect({ id: `b${i}`, width: 'fill', height: 6, radius: 8, fill: i === VALUES.length - 1 ? C.lime : C.raised }))),
  row({ width: 'fill' }, ...['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => row({ width: 'fill', justify: 'center' }, T(`d${i}`, d, 14, 600, C.muted)))))

// 4 sort: a keyed list and its sorted order (a keyed list morph matches rows by key)
const TASKS = [{ k: 'ship', s: 'Ship v2', p: 2 }, { k: 'fix', s: 'Fix login', p: 1 }, { k: 'docs', s: 'Write docs', p: 4 }, { k: 'demo', s: 'Record demo', p: 3 }]
const PRI = ['', C.coral, C.amber, C.cyan, C.violet]
const taskList = (id: string, order: typeof TASKS, hidden = false) => column({ id, x: 0, y: 0, width: CW - 60, gap: 8, hidden },
  ...order.map((t) => row({ id: t.k, key: t.k, kind: 'rect', width: 'fill', height: 52, pad: [0, 16, 0, 16], gap: 12, align: 'center', radius: 12, fill: C.raised },
    row({ kind: 'rect', pad: [4, 9, 4, 9], radius: 8, fill: `${PRI[t.p]}33` }, T('p', `P${t.p}`, 14, 700, PRI[t.p])), T('label', t.s, 20, 600))))
const sort = cell('sort', 3, row({ width: 'fill' }, label('Tasks'), fill(), T('by', 'Sorted by priority', 13, 600, C.violet, { opacity: 0 })),
  group({ id: 'lists', width: 'fill', height: 236, states: { sorted: { list: { hidden: true }, sorted: { hidden: false } } } }, taskList('list', TASKS), taskList('sorted', [...TASKS].sort((a, b) => a.p - b.p), true)))

// 5 design tool: drag out a box, round it, type into it
const design = group({ id: 'design', x: CW + GAP, y: CH + GAP, width: CW, height: CH },
  rect({ id: 'bg', width: CW, height: CH, radius: 28, fill: C.panel }),
  T('tag', 'DESIGN', 13, 700, C.muted, { x: 30, y: 30, font: { size: 13, weight: 700, letterSpacing: 1.6 } }),
  rect({ id: 'box', x: 110, y: 100, width: 380, height: 200, fill: C.violet, radius: 0 }),
  group({ id: 'words', x: 150, y: 170 }, T('word', '', 52, 700, C.ink), rect({ id: 'caret', x: 1, y: 4, width: 3, height: 56, fill: C.ink, opacity: 0 })),
  selection('sel', 'design.box', { radius: true, color: C.cyan }),
  selection('tsel', 'words.word', { handles: false, size: false, color: C.cyan, opacity: 0 }))

// 6 chat: the draft is typed and sent; it becomes a bubble
const bubble = (id: string, s: string, me: boolean, hidden = false, o: Partial<Node> = {}) => row({ id: `${id}row`, width: 'fill', hidden, ...(me ? {} : {}) },
  ...(me ? [fill()] : []),
  row({ id, kind: 'rect', pad: [12, 18, 12, 18], radius: 20, fill: me ? C.violet : C.raised, opacity: o.opacity }, T('msg', s, 19, 600, C.ink)))
const chat = cell('chat', 5, label('Messages'),
  column({ id: 'thread', width: 'fill', gap: 10, states: { sent: { sentrow: { hidden: false } } } },
    bubble('b0', 'Can it morph?', false, false, { opacity: 0 }), bubble('b1', 'Anything into anything.', true, false, { opacity: 0 }), bubble('sent', 'Show me.', true, true)),
  fill(),
  row({ id: 'composer', kind: 'rect', width: 'fill', height: 54, pad: [0, 8, 0, 18], gap: 10, align: 'center', radius: 27, fill: C.raised },
    group({ id: 'box', width: 'fill', height: 26 }, T('placeholder', 'Message', 19, 500, C.muted), T('draft', '', 19, 600), rect({ id: 'caret', x: 1, y: 0, width: 2.5, height: 25, fill: C.violet, opacity: 0 })),
    rect({ id: 'send', width: 40, height: 40, radius: 20, fill: C.violet })))

// 7 upgrade: the button becomes the pricing panel
const plan = (id: string, name: string, price: string, hot: boolean) => column({ id, kind: 'rect', width: 'fill', pad: 18, gap: 6, radius: 18, fill: hot ? C.lime : C.raised },
  T('name', name, 15, 700, hot ? C.stage : C.muted), T('price', price, 34, 700, hot ? C.stage : C.ink), T('per', 'per month', 14, 500, hot ? C.stage : C.muted))
const upgrade = cell('upgrade', 6, label('Billing'),
  column({ id: 'body', width: 'fill', gap: 16, states: { open: { intro: { hidden: true }, plans: { hidden: false } } } },
    column({ id: 'intro', width: 'fill', gap: 22, pad: [20, 0, 0, 0] },
      T('pitch', 'You’re on Starter.', 32, 700), row({ id: 'up', kind: 'rect', pad: [16, 28, 16, 28], radius: 16, fill: C.lime }, T('label', 'Upgrade', 20, 700, C.stage))),
    row({ id: 'plans', kind: 'rect', width: 'fill', gap: 12, pad: 12, radius: 22, fill: C.stage, hidden: true }, plan('free', 'Starter', '$0', false), plan('pro', 'Pro', '$12', true))))

// 8 navigation
const PAGES = ['Home', 'Projects', 'Team', 'Settings']
const nav = cell('nav', 7, label('Navigation'),
  row({ id: 'app', width: 'fill', gap: 18, states: Object.fromEntries(PAGES.map((_, k) => [`p${k}`, {
    ...Object.fromEntries(PAGES.flatMap((_, i) => [[`side.i${i}`, { fill: i === k ? `${C.cyan}2e` : C.panel }], [`side.i${i}.label`, { fill: i === k ? C.cyan : C.muted }]])),
    ...Object.fromEntries(PAGES.map((_, i) => [`main.h${i}`, { hidden: i !== k }])),
    'main.blocks.a': { width: [260, 120, 180, 300][k] }, 'main.blocks.b': { height: [90, 150, 60, 110][k] },
  }])) },
    column({ id: 'side', width: 170, gap: 6 }, ...PAGES.map((p, i) => row({ id: `i${i}`, kind: 'rect', width: 'fill', pad: [11, 14, 11, 14], radius: 10, fill: i ? C.panel : `${C.cyan}2e` }, T('label', p, 18, 600, i ? C.muted : C.cyan)))),
    column({ id: 'main', width: 'fill', gap: 14 }, ...PAGES.map((p, i) => T(`h${i}`, p, 30, 700, C.ink, { hidden: i > 0 })),
      column({ id: 'blocks', width: 'fill', gap: 10 }, rect({ id: 'a', width: 260, height: 18, radius: 9, fill: C.line }), rect({ id: 'b', width: 'fill', height: 90, radius: 14, fill: C.raised })))))

// 9 notifications
const toast = (id: string, title: string, body: string, tint: string) => row({ id, kind: 'rect', width: 'fill', pad: 14, gap: 14, align: 'center', radius: 18, fill: C.raised, opacity: 0 },
  rect({ width: 40, height: 40, radius: 12, fill: tint }), column({ gap: 3 }, T('title', title, 18, 700), T('body', body, 15, 500, C.muted)))
const toasts = cell('toasts', 8, label('Notifications'),
  column({ id: 'stack', width: 'fill', gap: 10, states: { cleared: { n0: { hidden: true } } } },
    toast('n0', 'Build passed', '128 frames, byte-identical', C.lime), toast('n1', 'Export ready', 'video.mp4 · 4.8 MB', C.cyan), toast('n2', 'New comment', '“Make it bounce more.”', C.coral)))

const board = group({ id: 'board', x: (W - (3 * CW + 2 * GAP)) / 2, y: (H - (3 * CH + 2 * GAP)) / 2 }, search, toggles, chart, sort, design, chat, upgrade, nav, toasts)
const CELLS = ['search', 'toggles', 'chart', 'sort', 'design', 'chat', 'upgrade', 'nav', 'toasts']

// ---- type on the screen -----------------------------------------------------------------------------------
const WORDS = ['Search.', 'Toggle.', 'Chart.', 'Sort.', 'Draw.', 'Chat.', 'Morph.', 'Navigate.', 'Notify.']
const kinetic = WORDS.map((w, i) => group({ id: `k${i}`, screen: true, x: 72, y: 900 }, T('w', w, 92, 700, C.ink, { opacity: 0 })))
const open = column({ id: 'open', screen: true, x: 0, y: 0, width: W, height: H, align: 'center', justify: 'center' },
  T('line', 'Every component. One script.', 110, 700, C.ink, { score: [{ at: 'component.', cues: ['stress'] }, { at: 'script.', cues: ['stress'] }] }))
const flexLine = column({ id: 'flexline', screen: true, x: 0, y: 910, width: W, align: 'center' },
  row({ id: 'pill', kind: 'rect', pad: [14, 30, 18, 30], radius: 22, fill: '#0d0c12e6' }, T('line', 'All of it. At once.', 56, 700, C.ink)))
const end = column({ id: 'end', screen: true, x: 0, y: 0, width: W, height: H, align: 'center', justify: 'center', gap: 22 },
  row({ id: 'mark', align: 'end', gap: 8 }, T('name', 'JellyBean', 150, 700, C.ink, { opacity: 0 }), rect({ id: 'dot', width: 40, height: 40, radius: 20, fill: C.lime, opacity: 0 }), group({ width: 1, height: 30 })),
  T('tag', 'Show them what you imagined.', 42, 500, C.muted),
  group({ width: 1, height: 18 }),
  row({ id: 'npm', kind: 'rect', pad: [14, 24, 14, 24], radius: 14, fill: C.panel }, T('cmd', 'npm i shapes-jellybean', 32, 600, C.lime)),
  T('url', 'shapeslab.dev/jellybean', 28, 500, C.muted))

// ---- time: 140 BPM ------------------------------------------------------------------------------------------
const B = 60000 / 140, BAR = 4 * B
const bt = (bar: number, beat = 0) => +(bar * BAR + beat * B).toFixed(3)
const at = (ms: number, ...cues: Cue[]): Cue => sequence(wait(Math.max(0, ms)), ...cues)
const p = (v: Sound, note: number, gain = 1, o: object = {}): Sound => ({ voice: typeof v === 'string' ? v : v.voice, note, gain, ...o })

/** Get to cell `i` for the downbeat of `bar`: odd cells whip (a fast move that lands on the beat), even ones cut. */
const goto = (i: number, bar: number, zoom = 2.85, whip = i % 2 === 1) => {
  const d = whip ? 320 : 0, yaw = [5, -5][i % 2], tilt = camera.orbit({ yaw, pitch: 3, duration: BAR - 420, ease: 'linear' })
  return at(bt(bar) - d, parallel(camera.fit(CELLS[i], { pad: 34, maxZoom: zoom, duration: d, ease: 'inOut' }), ...(whip ? [sound({ voice: 'swell', ms: 320, gain: 0.7 })] : []), sequence(wait(d), tilt)))
}
/** The cursor presses `target` exactly at `ms` (it travels there over `move` ms first). */
const tapAt = (ms: number, target: string, s: Sound | Sound[] = 'tap', move = 300, o: { pulse?: boolean } = {}) =>
  at(ms - 60 - move, cursor.move(target, { duration: move }), withSound(cursor.click(target, o), s))
/** The vignette's word, on screen for the bar. */
const word = (i: number, bar: number) => [
  at(bt(bar), withSound(reveal(`k${i}.w`, { from: 'scale', duration: 220 }), p('pop', 0, 0.35))),
  at(bt(bar + 1) - 160, hide(`k${i}.w`, { duration: 120 }))]
/** Compile in time order (each item is an at(): a sequence that starts with its wait), so later layouts see earlier ones. */
const inTime = (...items: (Cue | Cue[])[]) => parallel(...items.flat().map((c, i) => ({ c, i, t: 'seq' in c && 'wait' in c.seq[0] ? c.seq[0].wait : 0 })).sort((a, b) => a.t - b.t || a.i - b.i).map((x) => x.c))

const picture = inTime(
  cursor.hide({ duration: 0 }),
  set('words.caret', 'opacity', 0),
  set('board', 'opacity', 0), at(bt(1), set('board', 'opacity', 1)),
  // bar 0: the promise, word by word on the beat, over black
  at(0, withSound(reveal('open.line', { by: 'word', from: 'scale', stagger: B, duration: 300 }), ['kick', p('pop', 7, 0.5)])),
  at(bt(1) - 140, hide('open', { duration: 120 })),

  // 1 search (bar 1)
  goto(0, 1), ...word(0, 1),
  at(bt(1), cursor.show({ duration: 0 })),
  tapAt(bt(1, 0.75), 'search.field', 'tap', 260), at(bt(1, 0.75), state('search.field', 'focus', { duration: 120 })),
  at(bt(1, 1.1), withSound(type('search.field.input.query', 'motion', { interval: 40 }), 'tick')),
  at(bt(1, 2.2), withSound(parallel(...[0, 1, 2].map((r) => at(r * 90, set(`results.r${r}`, 'opacity', 1, { duration: 200, ease: 'out' })))), p('pop', 5, 0.6))),
  tapAt(bt(1, 3), 'results.r1'), at(bt(1, 3), state('results.r1', 'picked', { duration: 150 })),

  // 2 toggles (bar 2): three switches on three beats
  goto(1, 2), ...word(1, 2),
  ...[0, 1, 2].flatMap((k) => [tapAt(bt(2, k + 0.5), `t${k}.track`), at(bt(2, k + 0.5), withSound(state(`t${k}`, 'on', { duration: 220 }), p('thock', [0, 3, 7][k], 0.7)))]),

  // 3 chart (bar 3)
  goto(2, 3), ...word(2, 3),
  at(bt(3), cursor.hide({ duration: 150 })),
  at(bt(3, 0.25), withSound(state('chart.bars', 'filled', { duration: 750 }), p('swell', 0, 0.5, { ms: 600 }))),
  at(bt(3, 2), withSound(type('chart.stat', '+128%', { interval: 70 }), p('tick', 7, 0.8))),

  // 4 sort (bar 4): a keyed list morph
  goto(3, 4), ...word(3, 4),
  at(bt(4, 0.5), withSound(set('sort.by', 'opacity', 1, { duration: 150 }), 'tap')),
  at(bt(4, 1), withSound(parallel(state('sort.lists', 'sorted', { duration: 900 }), morph('sort.lists.list', 'sort.lists.sorted', { duration: 900 })), ['thock', p('pluck', 0, 0.6), p('pluck', 5, 0.5, { delay: B / 2 }), p('pluck', 7, 0.5, { delay: B })])),

  // 5 design (bars 5–6): draw, round, type
  goto(4, 5, 2.85), ...word(4, 5),
  at(bt(4, 2), cursor.move('design.box', { duration: 500 })),
  at(bt(5) - 170, cursor.shape('cross'), cursor.show({ duration: 0 })),
  at(bt(5) - 160, sequence(
    withSound(cursor.draw('design.box', { duration: 520 }), ['thock', p('swell', 0, 0.4, { ms: 700 })]),
    withSound(cursor.round('design.box', 60, { duration: 380 }), p('pluck', 7, 0.6)),
    parallel(cursor.shape('text'), set('sel', 'opacity', 0, { duration: 100 })),
    withSound(cursor.click('words.word', { pulse: true }), 'tap'), parallel(set('tsel', 'opacity', 1), set('words.caret', 'opacity', 1)),
    withSound(type('words.word', 'Hello.', { interval: 40 }), 'tick'),
    cursor.shape('arrow'))),
  at(bt(7), set('words.caret', 'opacity', 0)),

  // 6 chat (bar 7): replies pop in; the draft is typed and becomes a bubble
  goto(5, 7, 2.85, false), ...word(5, 7),
  at(bt(7), withSound(reveal('b0row.b0', { from: 'scale', duration: 260 }), p('pop', 0, 0.7))),
  at(bt(7, 0.5), withSound(reveal('b1row.b1', { from: 'scale', duration: 260 }), p('pop', 4, 0.7))),
  tapAt(bt(7, 1), 'composer.box'), at(bt(7, 1), set('composer.box.caret', 'opacity', 1)),
  at(bt(7, 1.4), withSound(type('composer.box.draft', 'Show me.', { interval: 38 }), 'tick')),
  tapAt(bt(7, 3), 'composer.send'),
  at(bt(7, 3), parallel(state('thread', 'sent', { duration: 380 }), morph('composer.box.draft', 'sent', { duration: 380 }), set('composer.box.caret', 'opacity', 0)), sound(p('pop', 9, 0.8))),

  // 7 upgrade (bar 8): the button becomes the panel
  goto(6, 8), ...word(6, 8),
  tapAt(bt(8, 1.5), 'upgrade.body.intro.up', 'tap', 420),
  at(bt(8, 1.5), withSound(parallel(state('upgrade.body', 'open', { duration: 700 }), morph('upgrade.body.intro.up', 'plans', { duration: 700 })), ['thock', p('sub', 0, 1), p('pluck', 12, 0.6)])),

  // 8 navigation (bar 9): the selection runs down the sidebar, a page per beat
  goto(7, 9), ...word(7, 9),
  ...[1, 2, 3].flatMap((k) => [tapAt(bt(9, k), `side.i${k}`), at(bt(9, k), withSound(state('nav.app', `p${k}`, { duration: 260 }), p('thock', [3, 5, 7][k - 1], 0.6)))]),

  // 9 notifications (bar 10)
  goto(8, 10), ...word(8, 10),
  at(bt(10), cursor.hide({ duration: 120 })),
  ...[0, 1, 2].map((k) => at(bt(10, k * 0.75), withSound(reveal(`stack.n${k}`, { from: 'below', duration: 320 }), p('pop', [0, 4, 7][k], 0.7)))),
  at(bt(10, 2.8), withSound(state('stack', 'cleared', { duration: 300 }), p('tap', -5, 0.8))),

  // bars 11–13: pull back: all nine at once, moving together; then the board tilts into depth
  at(bt(11) - 380, parallel(camera.fit('board', { pad: 40, duration: 380, ease: 'inOut' }), camera.orbit({ yaw: 0, pitch: 0, duration: 380 }))),
  at(bt(11, 0), withSound(parallel(state('chart.bars', 'alt', { duration: 500 }), state('nav.app', 'p0', { duration: 300 })), ['kick', p('sub', 0, 1.1)])),
  ...[0, 1, 2].map((k) => at(bt(11, 1) + k * B / 4, state(`t${k}`, 'default', { duration: 180 }))),
  at(bt(11, 1), sound(p('thock', 0, 0.8))),
  at(bt(11, 2), withSound(parallel(state('stack', 'default', { duration: 300 }), state('search.results.r1', 'default', { duration: 200 }), state('search.results.r2', 'picked', { duration: 200 })), p('pop', 7, 0.6))),
  at(bt(11, 3), withSound(parallel(...[0, 1, 2].map((k) => state(`t${k}`, 'on', { duration: 180 })), state('chart.bars', 'filled', { duration: 400 }), state('nav.app', 'p2', { duration: 300 })), ['thock', p('pluck', 12, 0.7)])),
  at(bt(12), withSound(parallel(camera.orbit({ yaw: -24, pitch: 22, duration: 2 * BAR, ease: 'house' }), camera.fit('board', { pad: 190, duration: 2 * BAR, ease: 'house' }),
    ...CELLS.map((c, i) => set(c, 'z', [140, 60, 200, 90, 240, 120, 30, 170, 80][i], { duration: 2 * BAR, ease: 'house' }))), [p('swell', 0, 0.8, { ms: 1400 }), p('bell', 0, 0.5)])),
  at(bt(12, 1), reveal('flexline.pill.line', { by: 'word', from: 'scale', stagger: B / 2, duration: 280 })),
  at(bt(13, 3), hide('flexline', { duration: 200 })),

  // bars 14–16: the end card
  at(bt(14) - 200, parallel(hide('board', { duration: 400 }))),
  at(bt(14), withSound(reveal('end.mark.name', { from: 'scale', duration: 420 }), ['kick', p('sub', 0, 1)])),
  at(bt(14, 1), withSound(reveal('end.mark.dot', { from: 'scale', duration: 300 }), [p('bell', 7, 0.9), p('bell', 12, 0.4, { delay: 6 })])),
  at(bt(14, 2), reveal('end.tag', { by: 'word', from: 'fade', stagger: 60, duration: 400 })),
  at(bt(15), withSound(reveal('end.npm', { from: 'scale', duration: 360 }), [p('pop', 12, 0.5), p('pluck', 19, 0.3)])),
  at(bt(15, 1), reveal('end.url', { from: 'fade', duration: 360 })),
)

// ---- the score ----------------------------------------------------------------------------------------------
const every = (from: number, until: number, step: number, s: Sound | ((i: number) => Sound)) =>
  Array.from({ length: Math.round((until - from) / step) }, (_, i) => at(from + i * step, sound(typeof s === 'function' ? s(i) : s)))
const ROOTS = [0, 0, -4, -4, 3, 3, -2, -2, 0, -4, 3, -2] // per bar, A minor: i–VI–III–VII
const score = parallel(
  ...every(bt(1), bt(11), B, p('kick', 0, 0.7)),
  ...every(bt(1) + B / 2, bt(11), B, p('hat', 0, 0.55, { pan: 0.25 })),
  ...every(bt(3), bt(11), B / 2, (i) => p('hat', 0, i % 2 ? 0.25 : 0.4, { pan: -0.25 })),
  ...ROOTS.slice(0, 10).map((n, i) => at(bt(i + 1), sound([p('sub', n, 0.9, { ms: BAR * 0.9 }), p('sub', n, 0.5, { delay: B * 2.5, ms: B * 1.2 })]))),
  ...every(bt(5), bt(11), B / 4, (i) => p('pluck', ROOTS[5 + Math.floor(i / 16)] + [12, 15, 19, 22][i % 4], 0.22, { pan: (i % 4) / 2 - 0.75, wet: 0.4 })),
  // the pull-back: the full band, then the tilt rides a pad
  ...every(bt(11), bt(12), B, p('kick', 0, 0.8)),
  ...every(bt(11), bt(12), B / 4, (i) => p('hat', 0, i % 2 ? 0.3 : 0.55)),
  at(bt(11), sound([p('sub', 0, 0.9, { ms: B * 1.8 }), p('sub', 3, 0.8, { delay: B * 2, ms: B * 1.8 })])),
  ...every(bt(11), bt(12), B / 4, (i) => p('pluck', [12, 15, 19, 24][i % 4] + (i >= 8 ? 3 : 0), 0.26, { pan: (i % 4) / 2 - 0.75, wet: 0.4 })),
  at(bt(12), sound([p('pad', 0, 0.9, { ms: 2 * BAR + 400 }), p('pad', 3, 0.6, { ms: 2 * BAR + 400 }), p('pad', 7, 0.6, { ms: 2 * BAR + 400 }), p('sub', 0, 0.8, { ms: 2 * BAR })])),
  ...every(bt(12), bt(14), B, p('kick', 0, 0.5)),
  ...every(bt(12), bt(14), B / 2, (i) => p('pluck', [12, 19, 15, 22, 24, 22, 19, 15][i % 8], 0.25, { wet: 0.5 })),
  at(bt(14), sound([p('pad', 0, 0.8, { ms: 3200 }), p('pad', 4, 0.6, { ms: 3200 }), p('pad', 7, 0.6, { ms: 3200 })])),
)

export default production({
  size: [W, H], fps: 30, background: C.stage, fonts: INTER, tail: 0, seed: 11,
  stage: group({ id: 'world' }, board, ...kinetic, open, flexLine, end),
  script: parallel(picture, score, wait(bt(17))),
})
