// Little Moments 09 — "One little victory" (a language-lesson moment). 12 s.
// A sentence with one word missing. A word tile is picked up, hesitates, then drops into the gap. A moment of
// anticipation, then "Correct!": colour spreads, the progress bar completes, and everything settles with a bounce.
// The lesson, palette and interface are invented.
import { column, cursor, group, morph, parallel, path, production, rect, row, sequence, set, sound, text } from '../../src/author'
import { INTER } from '../../src/props'
import type { Node } from '../../src/model'
import { W, H, at, note, sign, signature } from './common'

const C = { bg: '#fff8ef', ink: '#3b2f5c', muted: '#9b91ad', tile: '#ffffff', edge: '#e6deef', lip: '#ddd3ea', sunken: '#f1ebf6',
  teal: '#16b39a', tealLip: '#0e8a77', mint: '#e2f8f2', amber: '#ffb020', track: '#ede6f3', sun: '#ffd45c', coral: '#ff7a6b', lilac: '#a98bff' }

const word = (s: string) => text({ text: s, font: { size: 50, weight: 600 }, fill: C.ink })
const tile = (key: string, s: string, w: number) => row({ id: key, key, kind: 'rect', width: w, height: 76, align: 'center', justify: 'center', radius: 18,
  fill: C.tile, stroke: C.edge, strokeWidth: 3, shadow: { y: 6, blur: 0, color: C.lip, opacity: 1 } },
  text({ id: 'label', text: s, font: { size: 38, weight: 600 }, fill: C.ink }))
const hole = (key: string, w: number, fill = C.sunken) => rect({ id: key, key, width: w, height: 76, radius: 18, fill })
const page = (placed: boolean) => column({ id: placed ? 'pageB' : 'page', x: 360, y: 220, width: 1200, gap: 24, align: 'center', hidden: placed },
  text({ id: 'title', key: 'title', text: 'Fill in the missing word', font: { size: 46, weight: 700 }, fill: C.ink }),
  text({ id: 'hint', key: 'hint', text: 'She drinks coffee in the morning.', font: { size: 30, weight: 400 }, fill: C.muted }),
  rect({ key: 'gap1', width: 10, height: 10, fill: 'none' }),
  row({ id: 'sentence', key: 'sentence', gap: 20, align: 'center' }, word('Ella'), word('bebe'), placed ? tile('cafe', 'café', 160) : hole('slot', 160), word('por'), word('la'), word('mañana.')),
  rect({ key: 'gap2', width: 10, height: 70, fill: 'none' }),
  row({ id: 'bank', key: 'bank', gap: 22, align: 'center' }, tile('leche', 'leche', 160), placed ? hole('ghost', 160) : tile('cafe', 'café', 160), tile('pan', 'pan', 130), tile('agua', 'agua', 150)))

const progress = group({ id: 'progress' },
  path({ x: 372, y: 134, width: 24, height: 24, d: 'M3 3L21 21M21 3L3 21', stroke: C.muted, strokeWidth: 4 }),
  rect({ id: 'track', x: 440, y: 134, width: 1040, height: 24, radius: 12, fill: C.track }),
  rect({ id: 'fill', x: 440, y: 134, width: 832, height: 24, radius: 12, fill: C.amber },
    rect({ id: 'shine', x: 14, y: 5, width: 800, height: 6, radius: 3, fill: '#ffffff', opacity: 0.45 })))
const check = row({ id: 'check', kind: 'rect', x: 360, y: 860, width: 1200, height: 84, radius: 20, align: 'center', justify: 'center', fill: C.sunken, shadow: { y: 6, blur: 0, color: C.lip, opacity: 1 } },
  text({ id: 'label', text: 'CHECK', font: { size: 32, weight: 700, letterSpacing: 2 }, fill: C.muted }))
// the "Correct!" sheet rises from below the check button
const SHEET_Y = 730
const sheet = group({ id: 'sheet' },
  rect({ x: 0, y: SHEET_Y, width: W, height: H - SHEET_Y + 40, fill: C.mint }),
  rect({ id: 'badge', x: 360, y: SHEET_Y + 48, width: 76, height: 76, radius: 38, fill: C.teal },
    path({ x: 18, y: 22, width: 40, height: 32, d: 'M4 16L15 27L36 5', stroke: '#ffffff', strokeWidth: 7 })),
  text({ id: 'yes', x: 460, y: SHEET_Y + 58, text: 'Correct!', font: { size: 48, weight: 700 }, fill: C.tealLip }))
// colour spreads from the badge; confetti bursts from it
const BX = 398, BY = SHEET_Y + 86
const spread = rect({ id: 'spread', x: BX - 1400, y: BY - 1400, width: 2800, height: 2800, radius: 1400, fill: C.sun, opacity: 0 })
let seed = 11
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const CONF = Array.from({ length: 26 }, (_, i) => {
  const a = -Math.PI * (0.1 + 0.8 * rnd()), v = 260 + rnd() * 420, dot = i % 3 === 0
  return { id: `c${i}`, dx: Math.cos(a) * v * 1.4, dy: Math.sin(a) * v, w: dot ? 22 : 14 + rnd() * 12, h: dot ? 22 : 30 + rnd() * 20, fill: [C.sun, C.coral, C.teal, C.lilac, C.amber][i % 5], spin: (rnd() - 0.5) * 1080, r0: rnd() * 180 }
})
const confetti = CONF.map((c) => rect({ id: c.id, x: BX - c.w / 2, y: BY - c.h / 2, width: c.w, height: c.h, radius: c.w === c.h ? c.w / 2 : 3, fill: c.fill, opacity: 0, rotate: c.r0 }))

const stage = group({ id: 'stage' }, group({ id: 'world' }, spread, progress, page(false), page(true), group({ id: 'party' }, ...confetti), sheet, check), signature(C.ink))

const PICK = 2400, GO = 3900, LAND = 4600, TAP = 5900, YES = 6500
const bounce: [number, number, number, number] = [0.2, 1.5, 0.4, 1]
const picture = parallel(
  cursor.hide({ duration: 0 }), cursor.shape('touch'),
  set('world', 'opacity', 0), at(0, set('world', 'opacity', 1, { duration: 600, ease: 'out' })),
  set('sheet', 'ty', H - SHEET_Y + 60),
  set('camera', 'zoom', 1.18), set('camera', 'cy', 560),
  // 0:00–0:02 the exercise; the word tiles arrive
  ...['leche', 'cafe', 'pan', 'agua'].map((k, i) => parallel(set(`page.bank.${k}`, 'scale', 0.6), set(`page.bank.${k}`, 'opacity', 0),
    at(500 + i * 110, set(`page.bank.${k}`, 'scale', 1, { duration: 500, ease: bounce }), set(`page.bank.${k}`, 'opacity', 1, { duration: 200 }), sound(note('pop', 7 + i * 2, 0.25))))),
  at(1500, cursor.show({ duration: 200 }), cursor.move('page.bank.cafe', { duration: 800 })),
  // 0:02 picked up: the tile lifts
  at(PICK, cursor.hold('page.bank.cafe', GO - PICK), set('cursor', 'press', 1, { duration: 90 }), set('page.bank.cafe', 'scale', 1.08, { duration: 220, ease: 'out' }), set('page.bank.cafe', 'ty', -16, { duration: 220, ease: 'out' }), sound(note('tick', 4, 0.6))),
  // …it starts toward the gap, and hesitates
  at(PICK + 300, set('page.bank.cafe', 'ty', -150, { duration: 600, ease: [0.3, 0, 0.2, 1] }), set('page.bank.cafe', 'tx', -40, { duration: 600, ease: [0.3, 0, 0.2, 1] })),
  at(PICK + 1000, sequence(set('page.bank.cafe', 'tx', -30, { duration: 160 }), set('page.bank.cafe', 'tx', -46, { duration: 200 }), set('page.bank.cafe', 'tx', -40, { duration: 160 }))),
  // 0:04 …then commits: it drops into the gap, and the check button wakes up
  at(GO, morph('page', 'pageB', { duration: 700, ease: bounce }),
    set('page.bank.cafe', 'tx', 0, { duration: 700, ease: [0.3, 0, 0.2, 1], interrupt: true }), set('page.bank.cafe', 'ty', 0, { duration: 700, ease: [0.3, 0, 0.2, 1], interrupt: true }), set('page.bank.cafe', 'scale', 1, { duration: 700 })),
  at(GO, cursor.hold('pageB.sentence.cafe', LAND - GO)), // the fingertip stays on the tile all the way in
  at(LAND, set('cursor', 'press', 0, { duration: 120 }), sound([note('thock', 0, 0.6), note('pop', 12, 0.3)]),
    set('check', 'fill', C.teal, { duration: 250 }), set('check.label', 'fill', '#ffffff', { duration: 250 })),
  // 0:05 check… and a held breath
  at(5200, cursor.click('check', { sound: note('tap', -2, 0.6) })),
  at(TAP + 300, cursor.hide({ duration: 300 })),
  // 0:06.5 correct: the sheet, the colour, the confetti, the bar
  at(YES, set('sheet', 'ty', 0, { duration: 520, ease: bounce }),
    set('check', 'fill', C.tealLip, { duration: 200 }), set('check.label', 'text', 'CONTINUE'),
    set('pageB.sentence.cafe', 'fill', C.mint, { duration: 250 }), set('pageB.sentence.cafe', 'stroke', C.teal, { duration: 250 }), set('pageB.sentence.cafe.label', 'fill', C.tealLip, { duration: 250 }),
    sequence(set('pageB.sentence.cafe', 'scale', 1.18, { duration: 140, ease: 'out' }), set('pageB.sentence.cafe', 'scale', 1, { duration: 600, ease: bounce })),
    sound([note('bell', 12, 0.4, { wet: 0.4 }), note('pluck', 16, 0.35, { delay: 70 }), note('pluck', 19, 0.35, { delay: 140 }), note('bell', 24, 0.45, { delay: 210, wet: 0.5 }), note('swell', 0, 0.25, { ms: 600 })])),
  at(YES + 300, sequence(set('spread', 'scale', 0.01), parallel(set('spread', 'opacity', 0.55, { duration: 200 }), set('spread', 'scale', 1, { duration: 1300, ease: [0.2, 0.8, 0.3, 1] })))),
  at(YES + 500, set('spread', 'opacity', 0.22, { duration: 1400, ease: 'out' })),
  ...CONF.map((c, i) => at(YES + 350 + (i % 5) * 18, set(c.id, 'rotate', c.r0 + c.spin, { duration: 1600, ease: [0.2, 0.6, 0.5, 1] }))),
  ...CONF.map((c, i) => at(YES + 350 + (i % 5) * 18, sequence(parallel(set(c.id, 'opacity', 1), set(c.id, 'scale', 0.4)),
    parallel(set(c.id, 'tx', c.dx, { duration: 700, ease: [0.2, 0.7, 0.4, 1] }), set(c.id, 'ty', c.dy, { duration: 700, ease: [0.2, 0.7, 0.4, 1] }), set(c.id, 'scale', 1, { duration: 300 })),
    parallel(set(c.id, 'ty', c.dy + 160, { duration: 900, ease: 'in' }), set(c.id, 'opacity', 0, { duration: 900, ease: 'in' }))))),
  at(YES + 450, set('progress.fill', 'width', 1040, { duration: 900, ease: bounce }), set('progress.fill.shine', 'width', 1008, { duration: 900, ease: bounce }),
    ...[0, 2, 4, 7].map((n, i) => sound(note('keys', 12 + n, 0.3, { delay: i * 160, wet: 0.4 })))),
  at(YES + 1350, set('progress.fill', 'fill', C.teal, { duration: 300 }), sound(note('bell', 31, 0.25, { wet: 0.6 }))),
  // 0:08 everything settles, with a bounce
  at(YES + 1400, sequence(set('world', 'scale', 1.012, { duration: 160, ease: 'out' }), set('world', 'scale', 1, { duration: 700, ease: bounce }))),
  at(9900, set('world', 'opacity', 0, { duration: 700 })),
  at(10400, sign(1000)),
)

export default production({ size: [W, H], fps: 30, background: C.bg, fonts: INTER, stage, script: picture, tail: 1300 })
