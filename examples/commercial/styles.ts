// "JellyBean — Any look": eight interfaces in eight visual languages, one script, cut to a 120 BPM score.
// Render: pnpm export examples/commercial/styles.ts --mp4 --depth --fps 30 --out out/styles
//
// Each interface is a familiar kind of product (a photo feed, a short-video player, a ride map, a stay listing,
// a music player, a task board, a shop, a news front page), drawn in its genre's visual language with invented
// names and content: no real logos, names or trade dress. The eight sit on a 4×2 grid of full-frame sets; the
// camera whips along the grid one bar each, pulls back to show all eight still moving, tilts them into depth,
// and lands on the end card.
import { camera, column, cursor, group, hide, morph, parallel, path, production, rect, reveal, row, sequence, set, sound, state, text, type, wait, withSound } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue, Node, Sound } from '../../src/model'

const W = 1920, H = 1080
const T = (id: string, s: string, size: number, weight = 500, fill = '#000000', o: Partial<Node> = {}) =>
  text({ id, text: s, font: { size, weight, letterSpacing: size >= 36 ? -size * 0.03 : 0 }, fill, ...o })
const caps = (id: string, s: string, size: number, weight: number, fill: string, spacing: number, o: Partial<Node> = {}) =>
  text({ id, text: s.toUpperCase(), font: { size, weight, letterSpacing: spacing }, fill, ...o })
const fill = () => group({ width: 'fill', height: 1 })
const dot = (id: string | undefined, size: number, color: string, o: Partial<Node> = {}) => rect({ ...(id && { id }), width: size, height: size, radius: size / 2, fill: color, ...o })
/** Scale every number in a path (the icons below are drawn on a 24-unit grid). */
const scaled = (d: string, s: number) => d.replace(/-?\d*\.?\d+/g, (n) => String(+(+n * s).toFixed(2)))
const icon = (id: string | undefined, d: string, size: number, o: Partial<Node>) => path({ ...(id && { id }), d: scaled(d, size / 24), width: size, height: size, ...o })
const HEART = 'M12 21s-7.5-4.6-9.6-9.2C.8 8.2 3 4 7 4c2.1 0 3.6 1.1 5 3 1.4-1.9 2.9-3 5-3 4 0 6.2 4.2 4.6 7.8C19.5 16.4 12 21 12 21Z'
const BUBBLE = 'M4 5h16v11H9l-5 4Z'
const PLANE = 'M3 11 21 3l-6 18-3-7Z'
const STAR = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8Z'
const PLAY = 'M7 4v16l13-8Z'
const BAG = 'M5 8h14l-1 13H6Z M9 8V6a3 3 0 0 1 6 0v2'
const MAG = 'M10 17a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z M15 15l6 6'

// ---- the grid: eight full-frame sets, snaking left to right, then right to left ---------------------------------
const SX = W + 200, SY = H + 200
const spot = (i: number) => ({ x: (i < 4 ? i : 7 - i) * SX, y: Math.floor(i / 4) * SY })
const RIGHT = { x: 720, y: 90, w: 1100, h: 900 } // where each set's interface sits
/** A set: its backdrop, its word and caption on the left in the set's own voice, its interface on the right. */
const set_ = (id: string, i: number, bg: string, word: Node, note: Node, ui: Node) =>
  group({ id, ...spot(i), width: W, height: H }, rect({ id: 'bg', width: W, height: H, fill: bg }),
    group({ id: 'say', x: 120, y: 410 }, column({ gap: 18 }, word, note)), ui)
const phone = (id: string, bg: string, ...kids: Node[]) =>
  rect({ id, x: RIGHT.x + (RIGHT.w - 440) / 2, y: RIGHT.y, width: 440, height: 900, radius: 58, fill: bg, clip: true, shadow: { y: 30, blur: 60, color: '#000000', opacity: 0.28 } }, ...kids)
const browser = (id: string, bg: string, chrome: string, page: Node) =>
  rect({ id, x: RIGHT.x, y: RIGHT.y, width: RIGHT.w, height: RIGHT.h, radius: 22, fill: bg, clip: true, shadow: { y: 30, blur: 70, color: '#000000', opacity: 0.22 } },
    row({ x: 0, y: 0, width: RIGHT.w, height: 44, pad: [0, 20, 0, 20], gap: 8, align: 'center', kind: 'rect', fill: chrome } as Node, dot(undefined, 12, '#00000026'), dot(undefined, 12, '#00000026'), dot(undefined, 12, '#00000026')),
    { ...page, x: 0, y: 44 })
const statusBar = (ink: string) => row({ width: 'fill', height: 44, pad: [14, 30, 0, 34], align: 'center' }, T('clock', '9:41', 16, 600, ink), fill(),
  rect({ width: 18, height: 10, radius: 2, fill: ink }), group({ width: 6, height: 1 }), rect({ width: 24, height: 11, radius: 3, fill: 'none', stroke: ink, strokeWidth: 1.5 }))

// Flat illustrations stand in for photographs.
const scenery = (id: string, w: number, h: number, sky: string, sun: string, back: string, front: string) =>
  group({ id, width: w, height: h }, rect({ width: w, height: h, fill: sky }), dot(undefined, h * 0.26, sun, { x: w * 0.66, y: h * 0.16 }),
    path({ d: `M0 ${h} L0 ${h * 0.62} Q${w * 0.28} ${h * 0.36} ${w * 0.58} ${h * 0.6} T${w} ${h * 0.5} L${w} ${h} Z`, width: w, height: h, fill: back }),
    path({ d: `M0 ${h} L0 ${h * 0.8} Q${w * 0.4} ${h * 0.6} ${w * 0.75} ${h * 0.78} T${w} ${h * 0.74} L${w} ${h} Z`, width: w, height: h, fill: front }))
const cabin = (w: number, h: number) => group({ width: w, height: h }, scenery('land', w, h, '#cfe6ee', '#ffe4a8', '#8fb8a4', '#5e8f78'),
  path({ d: `M${w * 0.32} ${h * 0.62} L${w * 0.5} ${h * 0.36} L${w * 0.68} ${h * 0.62} Z`, width: w, height: h, fill: '#7a3e2c' }),
  rect({ x: w * 0.36, y: h * 0.6, width: w * 0.28, height: h * 0.22, fill: '#b5643f' }), rect({ x: w * 0.46, y: h * 0.68, width: w * 0.08, height: h * 0.14, fill: '#ffd58a' }))

// 1 · Feed: friendly, rounded, airy blue -------------------------------------------------------------------------
const F = { bg: '#e8eefb', card: '#ffffff', ink: '#141821', muted: '#6b7280', line: '#e6e8ee', accent: '#3d7cff', heart: '#ff3b5c' }
const post = (id: string, who: string, when: string, art: Node, likes: string, likes2: string, caption: string) =>
  column({ id, width: 'fill', gap: 12, states: { liked: { 'acts.like.off': { opacity: 0 }, 'acts.like.on': { opacity: 1 }, 'meta.n0': { hidden: true }, 'meta.n1': { hidden: false } } } },
    row({ width: 'fill', gap: 12, align: 'center' }, dot(undefined, 38, F.accent), column({ gap: 2 }, T('who', who, 16, 700, F.ink), T('when', when, 13, 500, F.muted))),
    group({ id: 'img', kind: 'rect', width: 396, height: 300, radius: 22, clip: true } as Node, art),
    row({ id: 'acts', width: 'fill', gap: 18, align: 'center' },
      group({ id: 'like', width: 28, height: 28 }, icon('off', HEART, 28, { stroke: F.ink, strokeWidth: 1.8 }), icon('on', HEART, 28, { fill: F.heart, opacity: 0 })),
      icon(undefined, BUBBLE, 26, { stroke: F.ink, strokeWidth: 1.8 }), icon(undefined, PLANE, 26, { stroke: F.ink, strokeWidth: 1.8 })),
    row({ id: 'meta', gap: 6 }, T('n0', likes, 15, 700, F.ink), T('n1', likes2, 15, 700, F.ink, { hidden: true }), T('cap', caption, 15, 500, F.muted)))
const feedUI = phone('fphone', F.card,
  column({ x: 0, y: 0, width: 440, gap: 14 }, statusBar(F.ink),
    row({ width: 'fill', pad: [0, 22, 0, 22], align: 'center' }, T('title', 'Home', 30, 700, F.ink), fill(), dot(undefined, 30, F.line), group({ width: 10, height: 1 }), dot(undefined, 30, F.line)),
    row({ width: 'fill', pad: [0, 22, 0, 22], gap: 14 }, ...[F.accent, '#ff8a3d', '#22c39a', '#b46cff', '#ffcc3d'].map((c) => rect({ width: 60, height: 60, radius: 30, fill: F.card, stroke: c, strokeWidth: 3 }, dot(undefined, 48, `${c}55`, { x: 6, y: 6 }))))),
  group({ id: 'feedview', x: 22, y: 212, width: 396, height: 688, clip: true },
    column({ id: 'scroll', x: 0, y: 0, width: 396, gap: 30, states: { down: { '': { y: -440 } } } },
      post('p0', 'maya.draws', '2h', scenery('art', 396, 300, '#ffd9a0', '#fff2c9', '#f08a5d', '#b83b5e'), '1,204 likes', '1,205 likes', 'golden hour'),
      post('p1', 'leo.outside', '5h', scenery('art', 396, 300, '#bfe3ff', '#ffffff', '#6aa6d8', '#2f5d8a'), '892 likes', '893 likes', 'first snow'))),
  icon('pop', HEART, 120, { x: 160, y: 380, fill: '#ffffff', opacity: 0 }))
const feed = set_('feed', 0, F.bg, T('word', 'Friendly.', 104, 700, F.ink), T('note', 'states · touch · scroll', 26, 500, F.muted), feedUI)

// 2 · Short video: immersive, dark, full-bleed -------------------------------------------------------------------
const V = { bg: '#050507', ink: '#ffffff', hot: '#ff2d55' }
const clip = (id: string, y: number, base: string, a: string, b: string) => group({ id, x: 0, y, width: 440, height: 900 },
  rect({ width: 440, height: 900, fill: base }), dot(undefined, 360, a, { x: 140, y: 120 }),
  path({ d: 'M0 620 Q110 520 220 610 T440 590 L440 900 L0 900 Z', width: 440, height: 900, fill: b }),
  path({ d: 'M0 700 Q120 640 240 700 T440 690 L440 900 L0 900 Z', width: 440, height: 900, fill: `${base}aa` }))
const railItem = (id: string, d: string, label: string, o: Partial<Node> = {}) => column({ id, gap: 4, align: 'center' }, icon('i', d, 36, { fill: V.ink, ...o }), T('n', label, 13, 700, V.ink))
const reelUI = phone('vphone', '#000000',
  group({ id: 'clips', x: 0, y: 0, width: 440, height: 900, states: { next: { c0: { y: -900 }, c1: { y: 0 } } } },
    clip('c0', 0, '#ff4f8b', '#ffd23f', '#7b2cff'), clip('c1', 900, '#13c2a3', '#f5f0e1', '#0b4f6c')),
  row({ x: 0, y: 56, width: 440, justify: 'center', gap: 26 }, T('t0', 'Following', 17, 600, '#ffffffaa'), T('t1', 'For You', 17, 700, V.ink)),
  column({ id: 'rail', x: 372, y: 430, gap: 22, align: 'center', states: { liked: { 'heart.i': { fill: V.hot } } } },
    dot(undefined, 46, '#ffffff', { stroke: V.ink, strokeWidth: 2 }), railItem('heart', HEART, '84.2K'), railItem('talk', BUBBLE, '1,032'), railItem('send', PLANE, 'Share')),
  column({ x: 22, y: 770, gap: 6 }, T('who', '@studio.ana', 18, 700, V.ink), group({ width: 300, height: 22 }, T('cap', '', 16, 500, V.ink))),
  rect({ x: 0, y: 884, width: 440, height: 4, fill: '#ffffff40' }), rect({ id: 'prog', x: 0, y: 884, width: 0, height: 4, fill: V.ink }),
  icon('pop', HEART, 140, { x: 150, y: 360, fill: V.hot, opacity: 0 }))
const reel = set_('reel', 1, V.bg, caps('word', 'Immersive', 100, 700, V.ink, -3), T('note', 'full-bleed · double-tap · swipe', 26, 500, '#ffffff80'), reelUI)

// 3 · Ride: live map, functional black and white -----------------------------------------------------------------
const R = { map: '#eef0f3', road: '#ffffff', park: '#cfe7c8', water: '#bcd8f0', ink: '#111111', muted: '#6e6e73', sel: '#f1f1f1' }
const ROUTE: [number, number][] = [[70, 110], [70, 300], [250, 300], [250, 430], [340, 430]]
const choice = (id: string, name: string, eta: string, price: string) => row({ id, kind: 'rect', width: 'fill', height: 64, pad: [0, 16, 0, 14], gap: 14, align: 'center', radius: 14, fill: '#ffffff', stroke: '#ffffff', strokeWidth: 2.5 },
  rect({ width: 52, height: 26, radius: 8, fill: R.sel }, rect({ x: 8, y: 8, width: 36, height: 10, radius: 4, fill: R.ink })),
  column({ gap: 2 }, T('name', name, 17, 700, R.ink), T('eta', eta, 13, 500, R.muted)), fill(), T('price', price, 17, 700, R.ink))
const rideUI = phone('rphone', R.map,
  group({ id: 'map', x: 0, y: 0, width: 440, height: 900 },
    rect({ x: 120, y: 140, width: 110, height: 130, radius: 10, fill: R.park }), rect({ x: 290, y: 60, width: 150, height: 200, radius: 10, fill: R.park }),
    path({ d: 'M0 470 Q120 440 220 500 T440 470 L440 560 L0 560 Z', width: 440, height: 560, fill: R.water }),
    ...['M70 0 V560', 'M250 0 V560', 'M0 300 H440', 'M0 110 H440', 'M380 0 V560', 'M0 430 H440'].map((d) => path({ d, width: 440, height: 560, stroke: R.road, strokeWidth: 16 })),
    path({ d: `M${ROUTE.map((p) => p.join(' ')).join(' L')}`, width: 440, height: 560, stroke: R.ink, strokeWidth: 7 }),
    group({ id: 'pin', x: 340 - 12, y: 430 - 12 }, rect({ id: 'ring', x: -14, y: -14, width: 52, height: 52, radius: 26, fill: `${R.ink}22` }), dot(undefined, 24, R.ink), dot(undefined, 10, '#ffffff', { x: 7, y: 7 })),
    group({ id: 'car', x: ROUTE[0][0] - 13, y: ROUTE[0][1] - 9 }, rect({ width: 26, height: 18, radius: 6, fill: R.ink }), rect({ x: 5, y: 4, width: 16, height: 6, radius: 2, fill: '#9aa3ad' }))),
  column({ id: 'sheet', kind: 'rect', x: 0, y: 520, width: 440, height: 380, pad: [14, 20, 20, 20], gap: 12, radius: 30, fill: '#ffffff', shadow: { y: -6, blur: 30, color: '#000000', opacity: 0.12 },
    states: { matched: { pick: { hidden: true }, trip: { hidden: false } } } } as Node,
    row({ width: 'fill', justify: 'center' }, rect({ width: 44, height: 5, radius: 3, fill: '#d6d6d9' })),
    column({ id: 'pick', width: 'fill', gap: 8, states: { comfort: { 'c1': { stroke: R.ink, fill: R.sel } } } },
      T('h', 'Choose a ride', 22, 700, R.ink), choice('c0', 'Standard', '4 min away', '$12'), choice('c1', 'Comfort', '3 min away', '$16'),
      row({ id: 'go', kind: 'rect', width: 'fill', height: 56, justify: 'center', align: 'center', radius: 14, fill: R.ink }, T('l', 'Confirm Comfort', 18, 700, '#ffffff'))),
    column({ id: 'trip', width: 'fill', gap: 14, hidden: true },
      T('h', 'Arriving in 3 min', 26, 700, R.ink),
      row({ width: 'fill', gap: 14, align: 'center' }, dot(undefined, 52, '#d9c7b8'), column({ gap: 3 }, T('d', 'Sam · 4.9 ★', 17, 700, R.ink), T('v', 'Gray hatchback', 14, 500, R.muted)), fill(),
        row({ kind: 'rect', pad: [8, 12, 8, 12], radius: 8, fill: R.sel }, T('plate', '7KX 204', 16, 700, R.ink))),
      row({ width: 'fill', gap: 10 }, ...['Message', 'Call', 'Share trip'].map((s) => row({ kind: 'rect', width: 'fill', height: 46, justify: 'center', align: 'center', radius: 12, fill: R.sel }, T(s.replace(' ', ''), s, 15, 600, R.ink)))))))
const ride = set_('ride', 2, '#d9dde3', T('word', 'Live.', 112, 700, R.ink), T('note', 'map · path · bottom sheet', 26, 500, R.muted), rideUI)

// 4 · Stay: airy, photographic, generous whitespace --------------------------------------------------------------
const S = { page: '#ffffff', ink: '#1f1f1f', muted: '#717171', line: '#ebebeb', teal: '#0f766e', tint: '#d7efec' }
const day = (i: number) => column({ id: `d${i}`, kind: 'rect', width: 'fill', height: 46, justify: 'center', align: 'center', radius: 23, fill: S.page }, T('n', String(10 + i), 16, 600, S.ink))
const RANGE = (stop: number) => Object.fromEntries([2, 3, 4, 5].filter((i) => i <= stop).flatMap((i) => [[`d${i}`, { fill: i === 2 || i === stop ? S.teal : S.tint }], [`d${i}.n`, { fill: i === 2 || i === stop ? '#ffffff' : S.ink }]]))
const stayUI = browser('sbrowser', S.page, '#f5f5f5',
  column({ x: 0, y: 0, width: RIGHT.w, pad: [22, 44, 0, 44], gap: 20 },
    row({ width: 'fill', align: 'center', gap: 16 }, dot(undefined, 30, S.teal), T('brand', 'havn', 24, 700, S.teal), fill(),
      row({ kind: 'rect', height: 48, pad: [0, 8, 0, 22], gap: 16, align: 'center', radius: 24, fill: S.page, stroke: S.line, strokeWidth: 1.5, shadow: { y: 4, blur: 12, color: '#000000', opacity: 0.08 } },
        T('a', 'Anywhere', 15, 600, S.ink), T('b', 'Any week', 15, 600, S.ink), T('c', 'Add guests', 15, 500, S.muted), dot(undefined, 34, S.teal)), fill(), dot(undefined, 34, '#dddddd')),
    row({ width: 'fill', align: 'center' }, column({ gap: 6 }, T('title', 'Cabin by the lake', 38, 600, S.ink), row({ gap: 6, align: 'center' }, icon(undefined, STAR, 16, { fill: S.ink }), T('r', '4.97 · 128 reviews · Lake Aurin', 16, 500, S.ink))), fill(),
      group({ id: 'save', width: 44, height: 44, states: { on: { off: { opacity: 0 }, on: { opacity: 1 } } } }, icon('off', HEART, 30, { x: 7, y: 7, stroke: S.ink, strokeWidth: 1.8 }), icon('on', HEART, 30, { x: 7, y: 7, fill: S.teal, opacity: 0 }))),
    row({ width: 'fill', gap: 10 },
      group({ kind: 'rect', width: 500, height: 300, radius: 18, clip: true } as Node, cabin(500, 300)),
      column({ width: 'fill', gap: 10 }, row({ width: 'fill', gap: 10 }, group({ kind: 'rect', width: 245, height: 145, radius: 14, clip: true } as Node, scenery('s1', 245, 145, '#e9e2d6', '#fff6e0', '#c9b79c', '#8c7a5b')), group({ kind: 'rect', width: 245, height: 145, radius: 14, clip: true } as Node, scenery('s2', 245, 145, '#bfe0ec', '#ffffff', '#5aa0b8', '#2d6c80'))),
        row({ width: 'fill', gap: 10 }, group({ kind: 'rect', width: 245, height: 145, radius: 14, clip: true } as Node, scenery('s3', 245, 145, '#f3d9c8', '#fff1e6', '#d9927a', '#9c4f3b')), group({ kind: 'rect', width: 245, height: 145, radius: 14, clip: true } as Node, scenery('s4', 245, 145, '#d6e8d1', '#fbfff2', '#88b07c', '#4a7a45'))))),
    row({ width: 'fill', gap: 40 },
      column({ width: 'fill', gap: 10, pad: [10, 0, 0, 0] }, T('k', 'Entire cabin · 4 guests · 2 bedrooms', 22, 600, S.ink), T('l', 'Wake up to still water and pine. A wood stove, a dock, and nobody else.', 17, 500, S.muted, { maxWidth: 520 })),
      column({ id: 'book', kind: 'rect', width: 420, pad: 22, gap: 14, radius: 20, fill: S.page, stroke: S.line, strokeWidth: 1.5, shadow: { y: 8, blur: 28, color: '#000000', opacity: 0.1 } },
        row({ gap: 6, align: 'end' }, T('p', '$210', 24, 700, S.ink), T('n', 'night', 16, 500, S.muted)),
        row({ id: 'cal', width: 'fill', gap: 2, states: { start: RANGE(2), range: RANGE(5) } }, ...[0, 1, 2, 3, 4, 5, 6].map(day)),
        row({ id: 'sum', width: 'fill', opacity: 0 }, T('a', '4 nights', 16, 500, S.muted), fill(), T('t', '$840', 16, 700, S.ink)),
        row({ id: 'reserve', kind: 'rect', width: 'fill', height: 52, justify: 'center', align: 'center', radius: 12, fill: S.teal, states: { done: { '': { fill: S.ink }, l0: { hidden: true }, l1: { hidden: false } } } },
          T('l0', 'Reserve', 18, 700, '#ffffff'), T('l1', 'Reserved', 18, 700, '#ffffff', { hidden: true }))))))
const stay = set_('stay', 3, '#f6f1ea', T('word', 'Airy.', 112, 600, S.ink), T('note', 'layout · date range · relayout', 26, 500, S.muted), stayUI)

// 5 · Music: moody, dark, saturated art --------------------------------------------------------------------------
const M = { bg: '#0e0b12', ink: '#ffffff', muted: '#a49cb0', track: '#2c2533', hot: '#ff7a59' }
const ART = { a: ['#ff7a59', '#ffd166', '#7b2cbf'], b: ['#3a86ff', '#8ecae6', '#ff006e'] }
const musicUI = phone('mphone', M.bg,
  column({ x: 0, y: 0, width: 440, pad: [0, 30, 0, 30], gap: 18 }, statusBar(M.ink),
    row({ width: 'fill', justify: 'center' }, caps('np', 'Now playing', 13, 700, M.muted, 2)),
    rect({ id: 'art', width: 380, height: 380, radius: 20, fill: ART.a[0], clip: true,
      states: { b: { '': { fill: ART.b[0] }, s0: { fill: ART.b[1] }, s1: { fill: ART.b[2] } } } },
      dot('s0', 260, ART.a[1], { x: 150, y: -40 }), rect({ id: 's1', x: -60, y: 220, width: 300, height: 300, radius: 150, fill: ART.a[2] })),
    row({ width: 'fill', align: 'center' }, column({ id: 'titles', gap: 4, states: { b: { t0: { hidden: true }, t1: { hidden: false }, a0: { hidden: true }, a1: { hidden: false } } } },
      T('t0', 'Midnight Arcade', 28, 700, M.ink), T('t1', 'Glass Rivers', 28, 700, M.ink, { hidden: true }), T('a0', 'Neon Fields', 17, 500, M.muted), T('a1', 'Lumen & Co', 17, 500, M.muted, { hidden: true })), fill(),
      icon(undefined, HEART, 28, { fill: M.hot })),
    column({ width: 'fill', gap: 8 },
      group({ width: 380, height: 14 }, rect({ y: 5, width: 380, height: 4, radius: 2, fill: M.track }), rect({ id: 'bar', y: 5, width: 110, height: 4, radius: 2, fill: M.ink }), dot('knob', 14, M.ink, { x: 103, y: 0 })),
      row({ width: 'fill' }, T('e', '1:12', 13, 600, M.muted), fill(), T('l', '3:40', 13, 600, M.muted))),
    row({ width: 'fill', align: 'center', justify: 'center', gap: 44 },
      icon(undefined, 'M20 4v16l-13-8Z M5 4v16', 30, { fill: M.ink }),
      group({ id: 'play', width: 80, height: 80, states: { on: { tri: { opacity: 0 }, bars: { opacity: 1 } } } }, dot(undefined, 80, M.ink),
        icon('tri', PLAY, 36, { x: 24, y: 22, fill: M.bg }), group({ id: 'bars', x: 27, y: 25, opacity: 0 }, rect({ width: 9, height: 30, radius: 2, fill: M.bg }), rect({ x: 17, width: 9, height: 30, radius: 2, fill: M.bg }))),
      icon('next', 'M4 4v16l13-8Z M19 4v16', 30, { fill: M.ink })),
    row({ width: 'fill', gap: 10, align: 'center', justify: 'center' },
      row({ id: 'eq', height: 22, gap: 3, align: 'end', states: Object.fromEntries([0, 1, 2, 3].map((k) => [`e${k}`, Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`q${i}`, { height: [6, 14, 22, 10, 18, 8, 20, 12][(i + k * 3) % 8] }]))])) },
        ...[0, 1, 2, 3, 4].map((i) => rect({ id: `q${i}`, width: 4, height: 4, radius: 1, fill: M.hot }))),
      T('dev', 'Playing on Living room', 14, 600, M.hot))))
const music = set_('music', 4, '#1b1022', T('word', 'Moody.', 112, 700, M.ink), T('note', 'icon swap · paint states · rhythm', 26, 500, M.muted), musicUI)

// 6 · Task board: productive, neutral, dense ---------------------------------------------------------------------
const K = { page: '#fafaf9', side: '#f1f0ee', card: '#ffffff', ink: '#1c1917', muted: '#78716c', line: '#e7e5e4', design: '#8b5cf6', eng: '#2563eb', bug: '#e11d48', done: '#16a34a' }
const tag = (s: string, c: string) => row({ kind: 'rect', pad: [3, 8, 3, 8], radius: 6, fill: `${c}1f` }, T('t', s, 12, 700, c))
const card = (id: string, title: string, t: [string, string], o: Partial<Node> = {}) => column({ id, kind: 'rect', width: 'fill', pad: 14, gap: 10, radius: 10, fill: K.card, stroke: K.line, strokeWidth: 1.5, ...o },
  tag(t[0], t[1]), T('title', title, 16, 600, K.ink), row({ width: 'fill', align: 'center' }, dot(undefined, 22, '#d6d3d1'), fill(), T('due', 'Fri', 12, 600, K.muted)))
const lane = (id: string, name: string, counts: string[], ...cards: Node[]) => column({ id, width: 'fill', gap: 10 },
  row({ width: 'fill', align: 'center', gap: 8 }, T('name', name, 15, 700, K.ink), ...counts.map((n, i) => row({ id: `n${i}`, kind: 'rect', pad: [2, 8, 2, 8], radius: 10, fill: K.side, hidden: i > 0 }, T('v', n, 13, 700, K.muted)))), ...cards)
const kanbanUI = browser('kbrowser', K.page, '#efeeec',
  row({ x: 0, y: 0, width: RIGHT.w, height: RIGHT.h - 44 },
    column({ kind: 'rect', width: 200, height: RIGHT.h - 44, pad: 20, gap: 10, fill: K.side } as Node,
      row({ gap: 10, align: 'center' }, rect({ width: 26, height: 26, radius: 7, fill: K.ink }), T('ws', 'Northwind', 16, 700, K.ink)), group({ width: 1, height: 10 }),
      ...['Inbox', 'My tasks', 'Sprint 14', 'Roadmap', 'Docs'].map((s, i) => row({ kind: 'rect', width: 'fill', pad: [8, 10, 8, 10], radius: 8, fill: i === 2 ? '#e7e5e4' : K.side }, T(`nav${i}`, s, 15, i === 2 ? 700 : 500, i === 2 ? K.ink : K.muted)))),
    column({ id: 'main', width: 'fill', pad: [24, 28, 0, 28], gap: 22, states: { moved: { 'lanes.doing.mv': { hidden: true }, 'lanes.done.mvd': { hidden: false }, 'lanes.doing.n0': { hidden: true }, 'lanes.doing.n1': { hidden: false }, 'lanes.done.n0': { hidden: true }, 'lanes.done.n1': { hidden: false } } } },
      row({ width: 'fill', align: 'center', gap: 12 }, T('h', 'Sprint 14', 30, 700, K.ink), fill(), ...['#f59e0b', '#10b981', '#6366f1'].map((c) => dot(undefined, 30, c, { stroke: K.page, strokeWidth: 2 })),
        row({ kind: 'rect', pad: [9, 16, 9, 16], radius: 8, fill: K.ink }, T('s', 'Share', 15, 700, '#ffffff'))),
      row({ id: 'lanes', width: 'fill', gap: 18 },
        lane('todo', 'To do', ['3'], card('a', 'Pricing page copy', ['Design', K.design]), card('b', 'Fix sign-in redirect', ['Bug', K.bug]), card('c', 'Onboarding emails', ['Eng', K.eng])),
        lane('doing', 'In progress', ['2', '1'], card('mv', 'Launch page', ['Design', K.design]), card('e', 'Search filters', ['Eng', K.eng])),
        lane('done', 'Done', ['2', '3'], card('mvd', 'Launch page', ['Design', K.design], { hidden: true, stroke: K.done }), card('f', 'Billing webhooks', ['Eng', K.eng]), card('g', 'Dark mode', ['Design', K.design]))))))
const kanban = set_('kanban', 5, '#e9e6e1', T('word', 'Productive.', 100, 700, K.ink), T('note', 'drag and drop · keyed relayout', 26, 500, K.muted), kanbanUI)

// 7 · Shop: minimal, monochrome, editorial product ---------------------------------------------------------------
const P = { page: '#f3f0ea', ink: '#141414', muted: '#7a756c', panel: '#e5dfd4', sage: '#9aae8f', clay: '#c8693f', coal: '#2b2b2b' }
const lampColor = (c: string) => ({ shade: { fill: c }, base: { fill: c }, stem: { fill: c } })
const swatch = (id: string, c: string) => rect({ id, width: 40, height: 40, radius: 20, fill: c, stroke: P.page, strokeWidth: 3 })
const shopUI = browser('pbrowser', P.page, '#e9e5dd',
  column({ x: 0, y: 0, width: RIGHT.w, pad: [22, 44, 0, 44], gap: 26 },
    row({ width: 'fill', align: 'center', gap: 28 }, caps('brand', 'Orro', 22, 700, P.ink, 8), fill(), ...['New', 'Lamps', 'Chairs', 'Objects'].map((s) => T(s, s, 15, 500, P.ink)), fill(),
      group({ id: 'bag', width: 34, height: 34 }, icon(undefined, BAG, 30, { stroke: P.ink, strokeWidth: 1.8, y: 2 }), row({ id: 'badge', kind: 'rect', x: 18, y: -6, width: 22, height: 22, radius: 11, justify: 'center', align: 'center', fill: P.clay, opacity: 0 }, T('n', '1', 12, 700, '#ffffff')))),
    row({ width: 'fill', gap: 50 },
      group({ id: 'lamp', kind: 'rect', width: 520, height: 680, radius: 4, fill: P.panel, states: { sage: lampColor(P.sage), clay: lampColor(P.clay), coal: lampColor(P.coal) } } as Node,
        path({ id: 'shade', d: 'M170 150 L350 150 L410 300 L110 300 Z', width: 520, height: 680, fill: P.sage }),
        rect({ id: 'stem', x: 254, y: 300, width: 12, height: 250, fill: P.sage }), rect({ id: 'base', x: 180, y: 550, width: 160, height: 26, radius: 13, fill: P.sage }),
        rect({ x: 120, y: 600, width: 280, height: 14, radius: 7, fill: '#00000014' })),
      column({ width: 'fill', gap: 18, pad: [60, 0, 0, 0] },
        caps('kind', 'Lighting', 13, 700, P.muted, 3), T('name', 'Arc Table Lamp', 46, 500, P.ink), T('price', '$189', 26, 500, P.ink),
        group({ width: 1, height: 8 }),
        row({ id: 'clabel', gap: 8, states: { clay: { c0: { hidden: true }, c1: { hidden: false } }, coal: { c0: { hidden: true }, c2: { hidden: false } } } },
          T('k', 'Color —', 16, 500, P.muted), T('c0', 'Sage', 16, 700, P.ink), T('c1', 'Clay', 16, 700, P.ink, { hidden: true }), T('c2', 'Coal', 16, 700, P.ink, { hidden: true })),
        row({ id: 'sw', gap: 14, states: { clay: { w0: { stroke: P.page }, w1: { stroke: P.ink } }, coal: { w0: { stroke: P.page }, w2: { stroke: P.ink } } } }, { ...swatch('w0', P.sage), stroke: P.ink }, swatch('w1', P.clay), swatch('w2', P.coal)),
        group({ width: 1, height: 12 }),
        row({ id: 'add', kind: 'rect', width: 'fill', height: 60, justify: 'center', align: 'center', fill: P.ink, states: { done: { l0: { hidden: true }, l1: { hidden: false } } } },
          caps('l0', 'Add to bag', 16, 700, '#ffffff', 2.5), caps('l1', 'Added', 16, 700, '#ffffff', 2.5, { hidden: true })),
        T('ship', 'Free shipping · 30-day returns', 15, 500, P.muted)))))
const shop = set_('shop', 6, '#dcd6cb', T('word', 'Minimal.', 108, 500, P.ink), T('note', 'paint states · swatches · badge', 26, 500, P.muted), shopUI)

// 8 · News: loud, brutalist, hard edges --------------------------------------------------------------------------
const N = { page: '#ffffff', ink: '#000000', hot: '#ff2a1f', sun: '#ffe14d' }
const HARD = { y: 10, blur: 0, color: N.ink, opacity: 1 }
const story = (id: string, kicker: string, head: string) => column({ id, kind: 'rect', width: 'fill', pad: 16, gap: 8, fill: N.page, stroke: N.ink, strokeWidth: 4, shadow: HARD, opacity: 0, states: { on: { '': { fill: N.sun } } } },
  caps('k', kicker, 13, 700, N.hot, 1.5), T('h', head, 22, 700, N.ink, { maxWidth: 280 }))
const TICK = 'MARKETS UP · RAIN LATER · LOCAL TEAM WINS · NEW BRIDGE OPENS · '
const newsUI = browser('nbrowser', N.page, '#eeeeee',
  column({ x: 0, y: 0, width: RIGHT.w, pad: [18, 36, 0, 36], gap: 18 },
    row({ width: 'fill', align: 'center' }, caps('mast', 'The Daily Loop', 54, 700, N.ink, -2), fill(), caps('date', 'Sun · Dec 20', 15, 700, N.ink, 1.5)),
    rect({ width: 'fill', height: 8, fill: N.ink }),
    row({ gap: 14, align: 'center' }, row({ id: 'brk', kind: 'rect', pad: [6, 12, 6, 12], fill: N.hot, opacity: 0 }, caps('l', 'Breaking', 16, 700, '#ffffff', 2)), caps('k', 'Interfaces', 16, 700, N.ink, 2)),
    group({ width: 1028, height: 170 }, caps('head', '', 76, 700, N.ink, -2.5, { maxWidth: 1000, font: { size: 76, weight: 700, letterSpacing: -2.5, lineHeight: 1 } })),
    group({ kind: 'rect', width: 'fill', height: 50, fill: N.ink, clip: true } as Node, group({ id: 'tick', x: 0, y: 12 }, caps('t', TICK + TICK + TICK, 20, 700, N.sun, 1.5))),
    row({ id: 'stories', width: 'fill', gap: 22 }, story('s0', 'Design', 'The button that became a page'), story('s1', 'Tech', 'One script, every screen'), story('s2', 'Culture', 'Why we cannot stop watching loading bars'))))
const news = set_('news', 7, N.sun, caps('word', 'Loud.', 120, 700, N.ink, -4), caps('note', 'type · ticker · hard shadows', 22, 700, N.ink, 1.5), newsUI)

const SETS = ['feed', 'reel', 'ride', 'stay', 'music', 'kanban', 'shop', 'news']
const grid = group({ id: 'grid', x: 0, y: 0 }, feed, reel, ride, stay, music, kanban, shop, news)

// ---- titles ---------------------------------------------------------------------------------------------------
const INK = '#0d0c12'
const open = column({ id: 'open', screen: true, x: 0, y: 0, width: W, height: H, align: 'center', justify: 'center', gap: 10 },
  T('line', 'Every look. One script.', 116, 700, '#f5f3fa', { score: [{ at: 'look.', cues: ['stress'] }, { at: 'script.', cues: ['stress'] }] }))
const curtain = rect({ id: 'curtain', screen: true, x: 0, y: 0, width: W, height: H, fill: INK })
const anyLine = column({ id: 'anyline', screen: true, x: 0, y: 910, width: W, align: 'center' },
  row({ id: 'pill', kind: 'rect', pad: [14, 30, 18, 30], radius: 22, fill: '#0d0c12e6', opacity: 0 }, T('line', 'Eight styles. Same engine.', 56, 700, '#f5f3fa')))
const end = column({ id: 'end', screen: true, x: 0, y: 0, width: W, height: H, align: 'center', justify: 'center', gap: 22 },
  row({ id: 'mark', align: 'end', gap: 8 }, T('name', 'JellyBean', 150, 700, '#f5f3fa', { opacity: 0 }), rect({ id: 'dot', width: 40, height: 40, radius: 20, fill: '#ff5c45', opacity: 0 }), group({ width: 1, height: 30 })),
  T('tag', 'Show them what you imagined.', 42, 500, '#8d8a9c'),
  group({ width: 1, height: 18 }),
  row({ id: 'npm', kind: 'rect', pad: [14, 24, 14, 24], radius: 14, fill: '#17161f' }, T('cmd', 'npm i shapes-jellybean', 32, 600, '#ff8a75')),
  T('url', 'shapeslab.dev/jellybean', 28, 500, '#8d8a9c'))

// ---- time: 120 BPM ----------------------------------------------------------------------------------------------
const B = 500, BAR = 4 * B
const bt = (bar: number, beat = 0) => bar * BAR + beat * B
const at = (ms: number, ...cues: Cue[]): Cue => sequence(wait(Math.max(0, ms)), ...cues)
const p = (v: Sound, note: number, gain = 1, o: object = {}): Sound => ({ voice: typeof v === 'string' ? v : v.voice, note, gain, ...o })
const inTime = (...items: (Cue | Cue[])[]) => parallel(...items.flat().map((c, i) => ({ c, i, t: 'seq' in c && 'wait' in c.seq[0] ? c.seq[0].wait : 0 })).sort((a, b) => a.t - b.t || a.i - b.i).map((x) => x.c))
/** The cursor presses `target` exactly at `ms`, travelling there over `move` ms first. */
const tapAt = (ms: number, target: string, s: Sound | Sound[] = 'tap', move = 260) =>
  at(ms - 60 - move, cursor.move(target, { duration: move }), withSound(cursor.click(target), s))
/** Arrive at set `i` on the downbeat of `bar` with a whip pan, and say its word. */
const arrive = (i: number, bar: number) => {
  const d = i ? 300 : 0
  return [
    at(bt(bar) - d, parallel(camera.fit(SETS[i], { pad: 0, duration: d, ease: 'inOut' }), ...(d ? [sound({ voice: 'swell', ms: 300, gain: 0.6 })] : []))),
    at(bt(bar), withSound(reveal(`${SETS[i]}.say.word`, { from: 'scale', duration: 260 }), p('pop', 0, 0.35))),
    at(bt(bar, 0.25), reveal(`${SETS[i]}.say.note`, { from: 'fade', duration: 300 })),
  ]
}
/** Bring the (hidden) cursor onto `target` in this set, in `shape`, and show it. */
const enter = (ms: number, target: string, shape: 'touch' | 'arrow') => at(ms, cursor.shape(shape), cursor.move(target, { duration: 1 }), cursor.show({ duration: 120 }))
const leave = (bar: number) => at(bt(bar + 1) - 360, cursor.hide({ duration: 120 }))
const hideSays = SETS.flatMap((s) => [set(`${s}.say.word`, 'opacity', 0), set(`${s}.say.note`, 'opacity', 0)])

const picture = inTime(
  cursor.hide({ duration: 0 }), ...hideSays,
  // bar 0: the promise, over black; the curtain lifts on the first set
  at(0, withSound(reveal('open.line', { by: 'word', from: 'scale', stagger: B * 0.75, duration: 300 }), ['kick', p('pop', 7, 0.5)])),
  at(bt(1) - 200, parallel(hide('open', { duration: 160 }), hide('curtain', { duration: 200 }))),

  // 1 feed: double-tap the photo, the heart pops and the count ticks; flick to the next post
  ...arrive(0, 1),
  enter(bt(1) + 20, 'p0.img', 'touch'),
  at(bt(1, 0.75) - 60, withSound(cursor.click('p0.img'), 'tap'), withSound(cursor.click('p0.img', { pulse: false }), p('tap', 5))),
  at(bt(1, 1.2), withSound(parallel(state('scroll.p0', 'liked', { duration: 160 }), sequence(set('fphone.pop', 'opacity', 1, { duration: 120 }), set('fphone.pop', 'scale', 1.25, { duration: 180, ease: 'out' }), set('fphone.pop', 'scale', 1, { duration: 160 }), wait(200), set('fphone.pop', 'opacity', 0, { duration: 200 }))), [p('pop', 12, 0.8), p('bell', 12, 0.25)])),
  at(bt(1, 2.6), withSound(parallel(cursor.drag('p0.img', 'fphone.title', { duration: 420 }), sequence(wait(150), state('feedview.scroll', 'down', { duration: 640 }))), p('swell', 7, 0.35, { ms: 400 }))),
  leave(1),

  // 2 short video: the caption types, double-tap for the big heart, swipe up to the next clip; the bar runs
  ...arrive(1, 2),
  at(bt(2), set('vphone.prog', 'width', 440, { duration: BAR * 0.6, ease: 'linear' })),
  at(bt(2, 0.2), withSound(type('vphone.cap', 'every frame is code', { interval: 28 }), p('tick', 0, 0.6))),
  enter(bt(2) + 20, 'clips.c0', 'touch'),
  at(bt(2, 1) - 60, withSound(cursor.click('clips.c0'), 'tap'), withSound(cursor.click('clips.c0', { pulse: false }), p('tap', 5))),
  at(bt(2, 1.45), withSound(parallel(state('vphone.rail', 'liked', { duration: 140 }), sequence(set('vphone.pop', 'opacity', 1, { duration: 100 }), set('vphone.pop', 'scale', 1.3, { duration: 180, ease: 'out' }), set('vphone.pop', 'scale', 1, { duration: 140 }), wait(160), set('vphone.pop', 'opacity', 0, { duration: 180 }))), [p('pop', 12, 0.9), p('sub', 0, 0.5, { ms: 300 })])),
  at(bt(2, 2.7), withSound(parallel(cursor.drag('clips.c0', 'vphone.rail', { duration: 380 }), sequence(wait(150), state('vphone.clips', 'next', { duration: 520 })), sequence(wait(150), set('vphone.prog', 'width', 0, { duration: 200 }), set('vphone.prog', 'width', 180, { duration: 700, ease: 'linear' }))), p('swell', 5, 0.5, { ms: 450 }))),
  leave(2),

  // 3 ride: pick Comfort, confirm, the sheet becomes the trip and the car drives the route
  ...arrive(2, 3),
  at(bt(3), sequence(...[0, 1, 2].map(() => sequence(set('pin.ring', 'scale', 1.5, { duration: 450, ease: 'out' }), set('pin.ring', 'scale', 1, { duration: 50 }))))),
  enter(bt(3) + 20, 'pick.c0', 'touch'),
  tapAt(bt(3, 0.75), 'pick.c1', 'tap', 200), at(bt(3, 0.75), state('sheet.pick', 'comfort', { duration: 160 })),
  tapAt(bt(3, 1.75), 'pick.go', p('thock', 0, 0.8), 220),
  at(bt(3, 1.85), withSound(state('rphone.sheet', 'matched', { duration: 420 }), [p('pluck', 7, 0.6), p('pluck', 12, 0.5, { delay: 120 })])),
  at(bt(3, 2.05), sequence(...ROUTE.slice(1).map(([x, y], k) => parallel(set('map.car', 'x', x - 13, { duration: [380, 360, 260, 220][k], ease: 'linear' }), set('map.car', 'y', y - 9, { duration: [380, 360, 260, 220][k], ease: 'linear' }))))),
  leave(3),

  // 4 stay: save it, pick a date range, the total appears, reserve
  ...arrive(3, 4),
  enter(bt(4) + 20, 'sbrowser.save', 'arrow'),
  tapAt(bt(4, 0.5), 'sbrowser.save', p('pop', 7, 0.6), 160), at(bt(4, 0.5), state('sbrowser.save', 'on', { duration: 160 })),
  tapAt(bt(4, 1.25), 'cal.d2', 'tap', 300), at(bt(4, 1.25), state('book.cal', 'start', { duration: 160 })),
  tapAt(bt(4, 2), 'cal.d5', p('tap', 5), 260), at(bt(4, 2), withSound(state('book.cal', 'range', { duration: 260 }), p('pluck', 7, 0.5))),
  at(bt(4, 2.25), set('book.sum', 'opacity', 1, { duration: 220 })),
  tapAt(bt(4, 3), 'book.reserve', p('thock', 3, 0.8), 260), at(bt(4, 3), withSound(state('book.reserve', 'done', { duration: 240 }), p('bell', 7, 0.35))),
  leave(4),

  // 5 music: play; the art, the titles and the meter change with the next track; the equaliser rides the beat
  ...arrive(4, 5),
  enter(bt(5) + 20, 'mphone.play', 'touch'),
  tapAt(bt(5, 0.5), 'mphone.play', p('thock', 0, 0.7), 120), at(bt(5, 0.5), state('mphone.play', 'on', { duration: 160 })),
  at(bt(5, 0.5), parallel(set('mphone.bar', 'width', 200, { duration: 900, ease: 'linear' }), set('mphone.knob', 'x', 193, { duration: 900, ease: 'linear' }))),
  ...Array.from({ length: 14 }, (_, k) => at(bt(5, 0.5 + k / 2), state('mphone.eq', `e${k % 4}`, { duration: 180 }))),
  tapAt(bt(5, 2.5), 'mphone.next', p('pluck', 12, 0.6), 220),
  at(bt(5, 2.5), parallel(state('mphone.art', 'b', { duration: 500 }), state('mphone.titles', 'b', { duration: 300 }),
    sequence(parallel(set('mphone.bar', 'width', 0, { duration: 180 }), set('mphone.knob', 'x', -7, { duration: 180 })), parallel(set('mphone.bar', 'width', 60, { duration: 800, ease: 'linear' }), set('mphone.knob', 'x', 53, { duration: 800, ease: 'linear' }))))),
  leave(5),

  // 6 board: drag the card from In progress to Done
  ...arrive(5, 6),
  enter(bt(6) + 20, 'doing.mv', 'arrow'),
  at(bt(6, 0.5), withSound(cursor.drag('doing.mv', 'done.mvd', { carry: true, duration: 700 }), [p('thock', 0, 0.6), p('pluck', 12, 0.5, { delay: 760 })])),
  at(bt(6, 0.5) + 150, state('kbrowser.main', 'moved', { duration: 700 })),
  at(bt(6, 2.5), withSound(set('done.mvd', 'fill', '#f0fdf4', { duration: 300 }), p('bell', 12, 0.3))),
  leave(6),

  // 7 shop: two colours, then add to bag; the badge pops
  ...arrive(6, 7),
  enter(bt(7) + 20, 'sw.w0', 'arrow'),
  tapAt(bt(7, 0.5), 'sw.w1', p('tap', 0), 160), at(bt(7, 0.5), parallel(state('pbrowser.lamp', 'clay', { duration: 340 }), state('pbrowser.sw', 'clay', { duration: 160 }), state('pbrowser.clabel', 'clay', { duration: 1 }))),
  tapAt(bt(7, 1.25), 'sw.w2', p('tap', 3), 160), at(bt(7, 1.25), parallel(state('pbrowser.lamp', 'coal', { duration: 380 }), state('pbrowser.sw', 'coal', { duration: 160 }), state('pbrowser.clabel', 'coal', { duration: 1 }))),
  tapAt(bt(7, 2.25), 'pbrowser.add', p('thock', 0, 0.8), 300), at(bt(7, 2.25), state('pbrowser.add', 'done', { duration: 1 })),
  at(bt(7, 2.5), withSound(reveal('bag.badge', { from: 'scale', duration: 300 }), [p('pop', 12, 0.8), p('bell', 19, 0.25)])),
  leave(7),

  // 8 news: breaking, the headline slams in, the ticker runs, stories drop with hard shadows
  ...arrive(7, 8),
  at(bt(8, 0.2), withSound(reveal('nbrowser.brk', { from: 'scale', duration: 200 }), p('kick', 0, 0.8))),
  at(bt(8, 0.5), withSound(type('nbrowser.head', 'EVERYTHING ON SCREEN CAN MOVE.', { interval: 24 }), p('thock', 7, 0.35))),
  at(bt(8), set('nbrowser.tick', 'x', -1400, { duration: 5 * BAR, ease: 'linear' })),
  ...[0, 1, 2].map((k) => at(bt(8, 2 + k * 0.33), withSound(reveal(`stories.s${k}`, { from: 'below', duration: 280 }), p('thock', [0, 3, 7][k], 0.5)))),
  enter(bt(8, 3), 'stories.s1', 'arrow'),
  tapAt(bt(8, 3.5), 'stories.s1', 'tap', 120), at(bt(8, 3.5), state('stories.s1', 'on', { duration: 140 })),
  at(bt(9) - 240, cursor.hide({ duration: 120 })),

  // bars 9–11: pull back to all eight, still moving; tilt the grid into depth
  at(bt(9) - 400, camera.fit('grid', { pad: 60, duration: 400, ease: 'inOut' })),
  at(bt(9), withSound(parallel(state('mphone.art', 'default', { duration: 500 }), state('mphone.titles', 'default', { duration: 1 }), state('vphone.clips', 'default', { duration: 500 }), state('feedview.scroll', 'default', { duration: 500 })), ['kick', p('sub', 0, 1.1)])),
  ...Array.from({ length: 12 }, (_, k) => at(bt(9, k / 2), state('mphone.eq', `e${(k + 2) % 4}`, { duration: 180 }))),
  at(bt(9, 1), parallel(state('pbrowser.lamp', 'clay', { duration: 400 }), state('pbrowser.sw', 'clay', { duration: 160 }), state('pbrowser.clabel', 'clay', { duration: 1 }), state('stories.s1', 'default', { duration: 200 }), state('stories.s2', 'on', { duration: 200 }))),
  at(bt(9, 2), parallel(state('vphone.clips', 'next', { duration: 500 }), state('kbrowser.main', 'default', { duration: 500 }), state('book.cal', 'start', { duration: 200 }))),
  at(bt(9, 3), parallel(state('mphone.art', 'b', { duration: 500 }), state('pbrowser.lamp', 'sage', { duration: 400 }), state('kbrowser.main', 'moved', { duration: 500 }), state('book.cal', 'range', { duration: 260 }))),
  at(bt(10), withSound(parallel(camera.orbit({ yaw: 22, pitch: 20, duration: 2 * BAR, ease: 'house' }), camera.fit('grid', { pad: 260, duration: 2 * BAR, ease: 'house' }),
    ...SETS.map((s, i) => set(s, 'z', [160, 60, 220, 100, 260, 40, 190, 120][i], { duration: 2 * BAR, ease: 'house' }))), [p('swell', 0, 0.8, { ms: 1400 }), p('bell', 0, 0.5)])),
  at(bt(10, 1) - 150, set('anyline.pill', 'opacity', 1, { duration: 150 })),
  at(bt(10, 1), reveal('anyline.pill.line', { by: 'word', from: 'scale', stagger: B / 2, duration: 280 })),
  at(bt(11, 3), hide('anyline', { duration: 200 })),

  // bars 12–14: the end card
  at(bt(12) - 300, set('curtain', 'opacity', 1, { duration: 300 })),
  at(bt(12), withSound(reveal('end.mark.name', { from: 'scale', duration: 420 }), ['kick', p('sub', 0, 1)])),
  at(bt(12, 1), withSound(reveal('end.mark.dot', { from: 'scale', duration: 300 }), [p('bell', 7, 0.9), p('bell', 12, 0.4, { delay: 6 })])),
  at(bt(12, 2), reveal('end.tag', { by: 'word', from: 'fade', stagger: 60, duration: 400 })),
  at(bt(13), withSound(reveal('end.npm', { from: 'scale', duration: 360 }), [p('pop', 12, 0.5), p('pluck', 19, 0.3)])),
  at(bt(13, 1), reveal('end.url', { from: 'fade', duration: 360 })),
)

// ---- the score: each set's bar leans toward its style -----------------------------------------------------------
const every = (from: number, until: number, step: number, s: Sound | ((i: number) => Sound)) =>
  Array.from({ length: Math.round((until - from) / step) }, (_, i) => at(from + i * step, sound(typeof s === 'function' ? s(i) : s)))
const ROOTS = [0, 0, 5, 3, -2, 0, 5, 7, -5, 0, 0] // per bar, in C: bright, then a turn for the news, home for the pull-back
const score = parallel(
  ...every(bt(1), bt(10), B, (i) => p('kick', 0, i >= 28 ? 0.9 : 0.65)), // harder kick under the news
  ...every(bt(1) + B / 2, bt(10), B, p('hat', 0, 0.5, { pan: 0.25 })),
  ...every(bt(2), bt(3), B / 4, (i) => p('hat', 0, i % 2 ? 0.2 : 0.35, { pan: -0.3 })), // the video bar is busier
  ...every(bt(5), bt(6), B / 2, (i) => p('pad', [0, 3, 7, 10][i % 4] - 2, 0.25, { ms: 420, wet: 0.6 })), // moody
  ...every(bt(6), bt(8), B / 2, (i) => p('hat', 0, 0.3, { pan: -0.25 })),
  ...ROOTS.slice(0, 9).map((n, i) => at(bt(i + 1), sound([p('sub', n, 0.85, { ms: BAR * 0.85 }), p('sub', n, 0.45, { delay: B * 2.5, ms: B * 1.2 })]))),
  ...every(bt(1), bt(5), B / 2, (i) => p('pluck', ROOTS[1 + Math.floor(i / 8)] + [12, 16, 19, 24][i % 4], 0.2, { pan: (i % 4) / 2 - 0.75, wet: 0.35 })),
  ...every(bt(6), bt(9), B / 4, (i) => p('pluck', ROOTS[6 + Math.floor(i / 16)] + [12, 16, 19, 23][i % 4], 0.18, { pan: (i % 4) / 2 - 0.75, wet: 0.35 })),
  ...every(bt(8), bt(9), B, p('bell', 19, 0.12)),
  // the pull-back: the band at full; the tilt rides a pad
  ...every(bt(9), bt(10), B / 4, (i) => p('hat', 0, i % 2 ? 0.3 : 0.5)),
  ...every(bt(9), bt(10), B / 4, (i) => p('pluck', [12, 16, 19, 24][i % 4] + (i >= 8 ? 5 : 0), 0.24, { pan: (i % 4) / 2 - 0.75, wet: 0.4 })),
  at(bt(9), sound([p('sub', 0, 0.9, { ms: B * 1.8 }), p('sub', 5, 0.8, { delay: B * 2, ms: B * 1.8 })])),
  at(bt(10), sound([p('pad', 0, 0.9, { ms: 2 * BAR + 400 }), p('pad', 4, 0.6, { ms: 2 * BAR + 400 }), p('pad', 7, 0.6, { ms: 2 * BAR + 400 }), p('sub', 0, 0.8, { ms: 2 * BAR })])),
  ...every(bt(10), bt(12), B, p('kick', 0, 0.5)),
  ...every(bt(10), bt(12), B / 2, (i) => p('pluck', [12, 19, 16, 23, 24, 23, 19, 16][i % 8], 0.24, { wet: 0.5 })),
  at(bt(12), sound([p('pad', 0, 0.8, { ms: 3200 }), p('pad', 4, 0.6, { ms: 3200 }), p('pad', 7, 0.6, { ms: 3200 })])),
)

export default production({
  size: [W, H], fps: 30, background: INK, fonts: INTER, tail: 0, seed: 13,
  stage: group({ id: 'world' }, grid, curtain, open, anyLine, end),
  script: parallel(picture, score, wait(bt(15))),
})
