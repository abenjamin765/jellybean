// "JellyBean — The Life Inside": a 38-second commercial made with JellyBean itself.
// Render: pnpm export examples/commercial/life-inside.ts --mp4 --depth --fps 30 --out out/life-inside
// (flat SVG preview without --depth; the sound is synthesized by src/audio.ts and muxed into the video)
//
// One continuous cast: the coral dot, the title, three task rows, the progress bar, the button, and the frame
// they live in. Absolute times (ms) follow the script's beats; the score is on a 120 BPM grid (500 ms a beat).
import { readFileSync } from 'node:fs'
import { compile } from '../../src/compile'
import { evaluate } from '../../src/timeline'
import { index } from '../../src/layout'
import { boxAt } from '../../src/render-svg'
import { beat, camera, cursor, column, group, hide, parallel, path, production, rect, reveal, row, sequence, set, sound, state, text, type, wait, withSound } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Node, Sound, Source } from '../../src/model'

const W = 1920, H = 1080
const C = {
  ivory: '#f4eee2', paper: '#fffcf6', well: '#f7f1e6', ink: '#1e1a15', muted: '#8a8174', line: '#e6ddcd',
  coral: '#ff6a4d', marigold: '#f2b33d', sage: '#5fa57e', lilac: '#9a8af0', code: '#1e1a15', codeInk: '#efe7d8',
}
const t = (id: string, s: string, size: number, weight = 500, fill = C.ink, o: Partial<Node> = {}) =>
  text({ id, text: s, font: { size, weight, letterSpacing: size >= 40 ? -size * 0.025 : 0 }, fill, ...o })

// ---- the cast ---------------------------------------------------------------------------------------------
const TASKS = [
  { id: 'water', label: 'Water the ferns', time: '8:00', tint: C.sage },
  { id: 'call', label: 'Call Mira', time: '12:30', tint: C.lilac },
  { id: 'deck', label: 'Send the deck', time: '4:00', tint: C.marigold },
]
const taskRow = (k: typeof TASKS[number]) => row({ id: k.id, key: k.id, kind: 'rect', width: 'fill', height: 84, pad: [0, 26, 0, 24], gap: 20, align: 'center', radius: 18, fill: C.well,
  states: { done: { check: { fill: k.tint, stroke: k.tint }, 'check.tick': { opacity: 1 }, label: { fill: C.muted } } } },
  rect({ id: 'check', width: 32, height: 32, radius: 16, stroke: C.line, strokeWidth: 2.5, fill: C.paper },
    path({ id: 'tick', x: 7, y: 8, width: 18, height: 16, d: 'M2 8.5L7 13.5L16 3', stroke: C.paper, strokeWidth: 3, opacity: 0 })),
  t('label', k.label, 26, 600),
  group({ width: 'fill', height: 1 }),
  row({ id: 'chip', kind: 'rect', pad: [7, 14, 7, 14], radius: 99, fill: `${k.tint}2e` }, t('time', k.time, 17, 600, C.ink)))

const tasks = column({ id: 'tasks', width: 'fill', gap: 12, states: {
  // compact: the day is done, the rows close up into one card
  stack: { '': { layout: { gap: 2 } }, water: { height: 64 }, call: { height: 64 }, deck: { height: 64 } },
  // spread: the same rows stand up side by side as tiles
  spread: { '': { layout: { dir: 'row', gap: 18 } },
    ...Object.fromEntries(TASKS.map((k) => [k.id, { height: 236, layout: { dir: 'column', align: 'start', pad: [26, 26, 26, 26], gap: 18 } }])) },
} }, ...TASKS.map(taskRow))

const INNER = 1120 - 2 * 52
const bar = rect({ id: 'bar', width: 'fill', height: 10, radius: 5, fill: C.line },
  rect({ id: 'fill', width: 0, height: 10, radius: 5, fill: C.coral,
    states: { p1: { '': { width: INNER / 3 } }, p2: { '': { width: (2 * INNER) / 3 } }, p3: { '': { width: INNER } } } }))
const button = row({ id: 'button', kind: 'rect', pad: [17, 30, 17, 30], radius: 16, fill: C.ink }, t('label', 'Plan tomorrow', 21, 600, C.paper))

const head = row({ id: 'head', width: 'fill', align: 'center', gap: 20 },
  column({ id: 'words', gap: 6, states: { cleared: { title: { hidden: true }, title2: { hidden: false }, sub: { hidden: true }, sub2: { hidden: false } } } },
    t('title', 'Good morning, Ada.', 54, 700), t('title2', 'All clear, Ada.', 54, 700, C.ink, { hidden: true }),
    t('sub', 'Three things today', 22, 500, C.muted), t('sub2', 'Nothing left today', 22, 500, C.muted, { hidden: true })),
  group({ width: 'fill', height: 1 }),
  rect({ id: 'avatar', width: 64, height: 64, radius: 32, fill: C.marigold }))

const chromeBar = row({ id: 'chrome', kind: 'rect', width: 'fill', height: 48, pad: [0, 20, 0, 20], gap: 9, align: 'center', fill: C.well, hidden: true },
  ...['#e9b4a6', '#ecd09a', '#b8d3b4'].map((f, i) => rect({ id: `light${i}`, width: 12, height: 12, radius: 6, fill: f })),
  group({ width: 24, height: 1 }),
  row({ id: 'url', kind: 'rect', width: 'fill', height: 28, pad: [0, 14, 0, 14], align: 'center', radius: 8, fill: C.paper }, t('addr', 'ada.today', 15, 500, C.muted)))
const slideNo = t('slideno', '04 — Today', 16, 600, C.muted, { hidden: true })

// the frame the interface lives in: a still on the stage, then a product in four contexts
const shot = column({ id: 'shot', kind: 'rect', x: 400, y: 150, width: 1120, height: 660, radius: 22, fill: C.paper, clip: true,
  shadow: { y: 26, blur: 70, color: '#5a4630', opacity: 0.16 },
  states: {
    portrait: { '': { x: 710, y: 70, width: 500, height: 900 }, body: { layout: { pad: [44, 34, 34, 34], gap: 30 } },
      'body.lead.head': { layout: { dir: 'column', align: 'start', gap: 18 } }, 'body.main': { layout: { gap: 24 } } },
    web: { '': { x: 260, y: 110, width: 1400, height: 820 }, chrome: { hidden: false }, body: { layout: { pad: [56, 72, 56, 72], gap: 40 } } },
    slide: { '': { x: 320, y: 150, width: 1280, height: 720 }, 'body.lead.slideno': { hidden: false }, body: { layout: { dir: 'row', pad: [72, 72, 72, 72], gap: 64, align: 'center' } },
      'body.main': { width: 'fill' }, 'body.lead.head.words': { layout: { gap: 14 } } },
  } },
  chromeBar,
  column({ id: 'body', width: 'fill', pad: [52, 52, 52, 52], gap: 34 },
    column({ id: 'lead', width: 'fill', gap: 20 }, slideNo, head),
    column({ id: 'main', width: 'fill', gap: 30 }, tasks, bar, row({ id: 'foot', width: 'fill' }, group({ width: 'fill', height: 1 }), button))))

// the dot: a coral actor that lives on the stage above the frame, starting on the avatar's shoulder
const DOT = 38
const dot = rect({ id: 'dot', x: 1448, y: 192, width: DOT, height: DOT, radius: DOT / 2, fill: C.coral, stroke: C.paper, strokeWidth: 4 })

// ---- copy (screen space: the camera never moves it) --------------------------------------------------------
const caption = (id: string, s: string, y = 900) => column({ id, screen: true, x: 0, y, width: W, align: 'center' }, t('line', s, 40, 600, C.ink))

// ---- the source reveal: real lines of this file, between the markers below ---------------------------------
const SRC = readFileSync(new URL(import.meta.url).pathname, 'utf8')
const block = (name: string) => { const m = SRC.match(new RegExp(`// #${name}\\n([\\s\\S]*?)\\n\\s*// #end`)); if (!m) throw new Error(`no #${name} block`); const ls = m[1].split('\n'); const ind = Math.min(...ls.filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length)); return ls.map((l) => l.slice(ind)) }
const before = block('before'), after = block('after')
const changed = before.findIndex((l, i) => l !== after[i])
// the changed word: the first quoted word that differs between the two lines
const quoted = (l: string) => [...l.matchAll(/'(\w+)'/g)]
const qi = quoted(before[changed]).findIndex((m, i) => m[1] !== quoted(after[changed])[i]?.[1])
const word = (l: string) => { const a = quoted(l)[qi]; return { pre: l.slice(0, a.index! + 1), w: a[1], post: l.slice(a.index! + 1 + a[1].length) } }
const edit = word(before[changed]), edited = word(after[changed])
if (edit.pre !== edited.pre || edit.post !== edited.post || before.length !== after.length || before.some((l, i) => i !== changed && l !== after[i]))
  throw new Error('the source reveal must change exactly one word')
const tok = (s: string) => s.split(/('[^']*'|\b(?:state|parallel|sequence|camera|fit|stagger)\b|\d+)/).filter(Boolean)
const tint = (s: string) => (s.startsWith("'") ? C.marigold : /^\d/.test(s) ? C.lilac : /^(state|parallel|sequence|stagger)$/.test(s) ? C.coral : /^(camera|fit)$/.test(s) ? '#8fc7b0' : C.codeInk)
const CODE = 30
const codeLine = (l: string, i: number): Node => i === changed
  ? row({ id: `l${i}`, height: CODE * 1.5, align: 'center' },
    ...tok(edit.pre).map((s, j) => t(`a${j}`, s, CODE, 500, tint(s), { font: { size: CODE, weight: 500 } })),
    row({ id: 'slot', kind: 'rect', radius: 5, fill: `${C.marigold}00`, states: { edited: { w: { hidden: true }, w2: { hidden: false } } } },
      t('w', edit.w, CODE, 500, C.marigold, { font: { size: CODE, weight: 500 } }),
      t('w2', edited.w, CODE, 500, C.marigold, { font: { size: CODE, weight: 500 }, hidden: true })),
    ...tok(edit.post).map((s, j) => t(`b${j}`, s, CODE, 500, tint(s), { font: { size: CODE, weight: 500 } })))
  : row({ id: `l${i}`, height: CODE * 1.5, align: 'center' }, ...(l.trim() ? tok(l) : [' ']).map((s, j) => t(`t${j}`, s, CODE, 500, tint(s), { font: { size: CODE, weight: 500 } })))
const codePanel = column({ id: 'code', screen: true, kind: 'rect', x: 1030, y: 250, width: 820, pad: [40, 44, 40, 44], gap: 2, radius: 22, fill: C.code, opacity: 0,
  shadow: { y: 24, blur: 60, color: '#000000', opacity: 0.25 } },
  t('file', 'life-inside.ts', 18, 600, C.muted), rect({ width: 1, height: 16 }),
  ...before.map(codeLine))

// ---- the end frame ----------------------------------------------------------------------------------------
const end = column({ id: 'end', x: 0, y: 0, width: W, height: H, align: 'center', justify: 'center', gap: 18 },
  row({ id: 'mark', align: 'end', gap: 6 }, t('name', 'JellyBean', 132, 700), rect({ id: 'period', width: 38, height: 38, radius: 19, fill: C.coral, opacity: 0 }), group({ width: 1, height: 26 })),
  t('tag', 'Show them what you imagined.', 40, 500, C.ink),
  rect({ width: 1, height: 26 }),
  row({ id: 'npm', kind: 'rect', pad: [12, 22, 12, 22], radius: 12, fill: C.well }, t('cmd', 'npm i shapes-jellybean', 30, 600, C.ink)),
  t('url', 'shapeslab.dev/jellybean', 27, 500, C.muted))

const stage = group({ id: 'world' }, end, shot, dot, caption('cap1', 'You designed an experience.'), caption('cap2', 'Not a picture of one.', 110),
  caption('cap3', 'Every move. Yours.', 930), codePanel)

// ---- geometry probe: where things sit in a given state (compiled with this same stage) ---------------------
const base: Source = production({ size: [W, H], fps: 30, background: C.ivory, fonts: INTER, stage, script: wait(0) })
const probe = (cues: Cue[] = []) => {
  const c = compile({ ...base, script: sequence(...cues) }, { baseDir: '.' }), v = evaluate(c, c.duration).values, nodes = index(c.scene)
  return (id: string) => { const n = [...nodes.values()].find((x) => x.id === id || x.id.endsWith(`.${id}`))!; const b = boxAt(n, v); return { ...b, x: b.x + b.w / 2, y: b.y + b.h / 2 } } // x, y: the centre
}
const at0 = probe()
const D0 = at0('dot')
/** Offset that puts the dot's centre on a point. */
const to = (p: { x: number; y: number }, dy = 0) => ({ tx: p.x - D0.x, ty: p.y - D0.y + dy })

// ---- the dot's behaviour ----------------------------------------------------------------------------------
type Off = { tx: number; ty: number }
let dotAt: Off = { tx: 0, ty: 0 }
const SQUASH = 110
/** A hop: it squashes, arcs over and lands on `p` with a bounce. The landing (and its sound) is SQUASH + ms after it starts. */
const hop = (p: Off, ms: number, lift = 140, land: Sound | Sound[] = 'thock'): Cue => {
  const from = dotAt, peak = Math.min(from.ty, p.ty) - lift
  dotAt = p
  return sequence(
    set('dot', 'scale', 0.78, { duration: SQUASH, ease: 'in' }),
    parallel(
      set('dot', 'scale', 1.18, { duration: ms * 0.5, ease: 'out' }),
      set('dot', 'tx', p.tx, { duration: ms, ease: [0.35, 0, 0.65, 1] }),
      sequence(set('dot', 'ty', peak, { duration: ms * 0.5, ease: 'out' }), set('dot', 'ty', p.ty, { duration: ms * 0.5, ease: 'in' }))),
    withSound(set('dot', 'scale', 0.86, { duration: 70, ease: 'out' }), land),
    set('dot', 'scale', 1, { duration: 260, ease: 'settle' }),
  )
}
/** Ride along with a relayout to `p` (same time and ease), then a small bounce where it lands. */
const ride = (p: Off, ms: number, land: Sound | Sound[] = 'tap'): Cue => {
  dotAt = p
  return sequence(
    parallel(set('dot', 'tx', p.tx, { duration: ms, ease: 'layout' }), set('dot', 'ty', p.ty, { duration: ms, ease: 'layout' })),
    withSound(set('dot', 'scale', 1.2, { duration: 120, ease: 'out' }), land), set('dot', 'scale', 1, { duration: 300, ease: 'settle' }))
}
/** Lands at `ms`. */
const hopAt = (ms: number, p: Off, flight: number, lift?: number, land?: Sound | Sound[]) => at(ms - SQUASH - flight, hop(p, flight, lift, land))
const at = (ms: number, ...cues: Cue[]): Cue => sequence(wait(ms), ...cues)
const p = (v: Sound, note: number, gain = 1, o: object = {}): Sound => ({ voice: typeof v === 'string' ? v : v.voice, note, gain, ...o })
const on = (pt: { x: number; y: number }, dy = 0): Off => ({ tx: pt.x - D0.x, ty: pt.y - D0.y + dy })
const LAYERS = { head: 70, water: 150, call: 120, deck: 95, bar: 50, foot: 170, dot: 260 } as const
const depth = (k: number, ms: number) => parallel(...Object.entries(LAYERS).map(([id, z]) => set(id, 'z', z * k, { duration: ms, ease: 'house' })))
const camTo = (cx: number, cy: number, zoom: number, ms: number) => parallel(...([['cx', cx], ['cy', cy], ['zoom', zoom]] as const).map(([k, v]) => set('camera', k, v, { duration: ms, ease: 'house' })))

// The move the source reveal shows, and the same move with one word changed. Both run in the film.
const close =
  // #before
  parallel(
    state('tasks', 'stack', { duration: 700 }),
    camera.fit('main', { pad: 110, maxZoom: 1.3 }),
  )
  // #end
const open =
  // #after
  parallel(
    state('tasks', 'spread', { duration: 700 }),
    camera.fit('main', { pad: 110, maxZoom: 1.3 }),
  )
  // #end

const stacked = probe([state('tasks', 'stack', { duration: 0 })])
const spread = probe([state('tasks', 'spread', { duration: 0 })])
const ctx = (name: string) => probe([state('tasks', 'stack', { duration: 0 }), state('shot', name, { duration: 0 })])
const onButton = (pr: ReturnType<typeof probe>) => on(pr('button'), -50)

// ---- the picture --------------------------------------------------------------------------------------------
const picture = parallel(
  cursor.hide({ duration: 0 }),
  set('code', 'tx', 60),
  // typed later: shown from nothing (their text is set from the start so layout knows their size)
  set('title2', 'chars', 0), set('sub2', 'chars', 0), set('slot.w2', 'chars', 0),
  // 00:00–00:05 the artifact: absolutely still; one quiet line
  at(900, reveal('cap1.line', { by: 'word', from: 'fade', stagger: 120, duration: 700 })),
  at(3900, hide('cap1', { duration: 500 })),

  // 00:05–00:09 the escape: it gathers itself, breaks out past the frame's edge, the camera follows it out,
  // and the flat picture turns out to have depth
  at(4500, set('dot', 'scale', 0.7, { duration: 380, ease: 'in' })),
  at(4880, parallel(sound(['tap', p('pop', 7, 0.6)]),
    set('dot', 'scale', 1.35, { duration: 260, ease: 'out' }),
    set('dot', 'tx', 230, { duration: 620, ease: [0.2, 0.7, 0.4, 1] }),
    sequence(set('dot', 'ty', -150, { duration: 360, ease: 'out' }), set('dot', 'ty', -110, { duration: 260, ease: 'inOut' })),
    sequence(wait(260), set('dot', 'scale', 1, { duration: 360, ease: 'settle' })),
    camTo(D0.x + 120, D0.y + 40, 1.7, 1100),
  )),
  ((dotAt = { tx: 230, ty: -110 }), wait(0)),
  at(6150, parallel(camera.orbit({ yaw: -30, pitch: 16, duration: 1900 }), depth(1, 1900), camTo(W / 2 + 60, H / 2 - 20, 1.02, 1900))),
  at(6500, reveal('cap2.line', { by: 'word', from: 'fade', stagger: 110, duration: 600 })),
  at(8300, hide('cap2', { duration: 400 })),

  // 00:09–00:20 the performance: the dot drops back in, and every landing sets off the next thing
  at(8500, parallel(camera.orbit({ yaw: -8, pitch: 6, duration: 1300 }), depth(0.35, 1300), camera.fit('tasks', { pad: 120, maxZoom: 1.35, duration: 1300 }))),
  ...TASKS.flatMap((k, i) => [
    hopAt(9000 + i * 1000, on(at0(`${k.id}.check`)), i ? 400 : 520, i ? 110 : 170),
    at(9070 + i * 1000, parallel(withSound(state(k.id, 'done', { duration: 260 }), p('pluck', [0, 3, 7][i], 0.9)), state('fill', `p${i + 1}`, { duration: 500 }))),
  ]),
  // the full bar sends the dot up to the title, which rewrites itself
  hopAt(12000, { tx: at0('words').x + at0('words').w / 2 + 40 - D0.x, ty: at0('words').y - at0('words').h / 2 - D0.y }, 460, 120, ['thock', p('pluck', 12, 0.7)]),
  at(12100, camera.fit('head', { pad: 100, maxZoom: 1.5, duration: 900 })),
  at(12300, set('title', 'chars', 0, { duration: 520, ease: 'linear' }), set('sub', 'chars', 0, { duration: 300, ease: 'linear' })),
  at(13130, state('words', 'cleared', { duration: 0 })),
  at(13150, withSound(type('title2', 'All clear, Ada.', { interval: 60 }), p('tick', 0, 0.9, { pan: 0.2 }))),
  at(14250, withSound(type('sub2', 'Nothing left today', { interval: 34 }), p('tick', 5, 0.5, { pan: -0.2 }))),
  // the rows close up into one card; the dot rides down to the button and presses it
  at(15000, close, sound(['thock', p('sub', 0, 0.8)]), set('bar', 'opacity', 0.3, { duration: 600 })),
  hopAt(16000, onButton(stacked), 520, 150, ['thock', p('pluck', 10, 0.7)]),
  at(16330, withSound(set('button', 'scale', 0.95, { duration: 90, ease: 'out' }), ['tap', p('pop', 5, 0.5)]), set('button', 'scale', 1, { duration: 300, ease: 'settle' })),
  // pull back to the whole frame; two small hops on the beat, and a held breath
  at(17000, parallel(camera.fit('shot', { pad: 90, duration: 1400 }), camera.orbit({ yaw: 0, pitch: 0, duration: 1400 }), depth(0, 1400))),
  hopAt(18500, { tx: onButton(stacked).tx - 160, ty: onButton(stacked).ty }, 380, 110, ['thock', p('pluck', 7, 0.6)]),
  hopAt(19500, onButton(stacked), 380, 80, ['thock', p('pluck', 12, 0.6)]),

  // 00:20–00:27 the secret: everything stops; the source comes in; one word changes, and the same rows move differently
  at(20600, camera.fit('shot', { pad: 50, area: [40, 0, 960, H], duration: 900 })),
  at(21000, parallel(set('code', 'opacity', 1, { duration: 500 }), set('code', 'tx', 0, { duration: 600, ease: 'out' }))),
  at(21900, withSound(set('slot', 'fill', `${C.marigold}55`, { duration: 220, ease: 'out' }), 'tap')),
  at(22500, parallel(set('slot.w', 'chars', 0, { duration: 0 }), set('slot', 'fill', `${C.marigold}00`, { duration: 120 })), sound(p('tick', -3, 1))),
  at(22520, state('slot', 'edited', { duration: 0 })),
  at(22650, withSound(type('slot.w2', edited.w, { interval: 70 }), p('tick', 2, 0.9))),
  at(23300, parallel(set('code', 'opacity', 0, { duration: 500 }), set('code', 'tx', 60, { duration: 500, ease: 'in' }))),
  at(23500, open, ride(onButton(spread), 700, ['thock', p('sub', -4, 0.9), p('pluck', 7, 0.8)])),
  at(24600, reveal('cap3.line', { by: 'word', from: 'fade', stagger: 110, duration: 600 })),
  at(26500, hide('cap3', { duration: 400 })),

  // 00:27–00:33 the possibility: the same product finds new homes; it recomposes instead of shrinking
  at(26900, parallel(state('tasks', 'stack', { duration: 650 }), ride(onButton(stacked), 650, p('thock', 0, 0.7)))),
  at(27100, camera.reset({ duration: 900 })),
  ...(['portrait', 'web', 'slide'] as const).flatMap((name, i) => {
    const t0 = 27600 + i * 1800
    return [
      at(t0, parallel(sound({ voice: 'swell', ms: 520, gain: 0.8, delay: -420 }), state('shot', name, { duration: 900 }),
        ride(onButton(ctx(name)), 900, ['thock', p('sub', [0, -4, -2][i], 0.8), p('pluck', [7, 3, 5][i], 0.7)]))),
    ]
  }),

  // 00:33–00:38 the signature: the frame steps back; the dot finds its place as the full stop
  at(33000, parallel(hide('shot', { duration: 700 }), set('shot', 'scale', 0.96, { duration: 700, ease: 'in' }))),
  at(33200, reveal('end.mark.name', { from: 'fade', duration: 800 })),
  hopAt(34200, on(at0('end.mark.period')), 760, 260, [p('bell', 0, 1), p('bell', 7, 0.45, { delay: 4 }), p('pad', -12, 1.2, { ms: 3800 })]),
  at(34800, reveal('end.tag', { by: 'word', from: 'fade', stagger: 90, duration: 700 })),
  at(35700, reveal('end.npm', { from: 'fade', duration: 600 })),
  at(36000, reveal('end.url', { from: 'fade', duration: 600 })),
)

// ---- the score: built from the cast's own sounds (landings, keys, taps) on a 120 BPM grid ------------------------
const every = (from: number, until: number, step: number, s: Sound | ((i: number) => Sound)) =>
  Array.from({ length: Math.floor((until - from) / step) }, (_, i) => at(from + i * step, sound(typeof s === 'function' ? s(i) : s)))
const ARP = [0, 3, 7, 10, 12, 10, 7, 3]
const score = parallel(
  at(4500, sound({ voice: 'swell', ms: 380, gain: 0.5 })),
  at(6150, sound([{ voice: 'swell', ms: 1900, gain: 0.9 }, p('pad', 0, 0.8, { ms: 3200 }), p('pad', 7, 0.6, { ms: 3200 })])),
  // performance: the landings are the kick; hats come in, then the sub, then a plucked line
  ...every(9250, 15000, 500, p('hat', 0, 0.7, { pan: 0.3 })),
  ...[[9000, 0], [11000, -4], [13000, -2], [15000, 0], [17000, -4], [19000, -2, 950]].map(([ms, n, len = 1900]) => at(ms, sound(p('sub', n, 0.75, { ms: len })))),
  ...every(12000, 20000, 1000, p('kick', 0, 0.55)),
  ...every(15000, 20000, 250, (i) => p('hat', 0, i % 2 ? 0.35 : 0.6, { pan: i % 2 ? -0.3 : 0.3 })),
  ...every(16000, 20000, 250, (i) => p('pluck', ARP[i % 8] + 12, 0.32, { pan: (i % 4) / 2 - 0.75, wet: 0.4 })),
  // the secret: a breath of silence, then the edit sets a new rhythm in threes
  at(20600, sound({ voice: 'swell', ms: 700, gain: 0.35 })),
  ...every(23500, 27000, 1000, p('kick', 0, 0.55)),
  ...every(23500, 32800, 1000 / 3, (i) => p('hat', 0, i % 3 ? 0.3 : 0.55, { pan: [0.3, -0.3, 0][i % 3] })),
  ...every(23500, 27000, 1000 / 3, (i) => p('pluck', [0, 7, 3, 10, 7, 5][i % 6] + 12, 0.3, { wet: 0.45 })),
  ...[[23500, -4], [25500, -2], [27500, 0], [29500, -4], [31500, -2]].map(([ms, n]) => at(ms, sound(p('sub', n, 0.7, { ms: 1900 })))),
  ...every(27500, 33000, 500, p('kick', 0, 0.45)),
  // the signature: everything resolves onto one chord under the bell
  at(33000, sound([p('pad', 0, 0.7, { ms: 5000 }), p('pad', 4, 0.5, { ms: 5000 }), p('pad', 7, 0.5, { ms: 5000 })])),
)

export default production({
  size: [W, H], fps: 30, background: C.ivory, fonts: INTER, tail: 0, seed: 7,
  stage,
  script: parallel(picture, score, wait(38000)),
})
