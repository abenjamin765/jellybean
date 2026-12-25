// Little Moments 10 — "A little more curious" (a search moment). 14 s.
// An empty field and a blinking caret. "why is the sky blue?" is typed. The field becomes a horizon, the letters
// lift away as particles of light, and a beam of sunlight crosses an abstract atmosphere, scattering blue as it goes.
// Then the particles find their way back and become the question again. The interface is invented.
import { cursor, group, parallel, path, production, rect, sequence, set, sound, state, text, type, withSound } from '../../src/author'
import { INTER } from '../../src/props'
import type { Cue } from '../../src/model'
import { W, H, at, note, sign, signature } from './common'

const C = { page: '#ffffff', ink: '#1f2430', edge: '#e3e4ea', muted: '#8a8f9c', light: '#fff4cf', warm: '#ffb36b', sun: '#fff7e0' }
const CY = 540, PX = 530, PW = 860, PH = 84
const Q = 'why is the sky blue?'

// ---- the atmosphere: a night sky, then a blue that arrives with the light ------------------------------------------
const band = (id: string, fill: string, o = 1) => rect({ id, x: -200, y: -100, width: W + 400, height: CY + 100, fill, opacity: o })
const night = band('night', 'linear(180deg, #060a18, #0a1330 30%, #13224a 60%, #2a3561 85%, #4a3f63)')
const blue = band('blue', 'linear(180deg, #1d4fb8, #2f6fd6 30%, #4d8ce6 55%, #7fb0f0 80%, #c5dcf8)', 0)
const ground = rect({ id: 'ground', x: -200, y: CY, width: W + 400, height: H - CY + 200, fill: 'linear(180deg, #1a2238, #070b16 60%)' })
const glowAt = (id: string, x: number, y: number, d: number, fill: string, o = 0) => rect({ id, x: x - d / 2, y: y - d / 2, width: d, height: d, radius: d / 2, fill, opacity: o, blur: d / 4 })
const SUN = [1760, 130] as const, END = [260, CY] as const
const beamD = `M${SUN[0]} ${SUN[1]} L${END[0]} ${END[1]}`
const sky = group({ id: 'sky', opacity: 0 }, night, blue, ground,
  glowAt('sunGlow', SUN[0], SUN[1], 360, C.sun), glowAt('sunCore', SUN[0], SUN[1], 70, '#ffffff'),
  glowAt('dusk', END[0], END[1], 520, C.warm),
  path({ id: 'beamGlow', x: 0, y: 0, width: W, height: H, d: beamD, stroke: C.sun, strokeWidth: 46, opacity: 0.22, blur: 18, trim: 0 }),
  path({ id: 'beam', x: 0, y: 0, width: W, height: H, d: beamD, stroke: '#ffffff', strokeWidth: 7, blur: 2, trim: 0 }))

// blue light scattered from points along the beam (seeded)
let seed = 5
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const SCAT = Array.from({ length: 80 }, (_, i) => {
  const u = rnd(), x = SUN[0] + (END[0] - SUN[0]) * u, y = SUN[1] + (END[1] - SUN[1]) * u, a = rnd() * Math.PI * 2, r = 120 + rnd() * 620, d = 5 + rnd() * 10
  return { id: `s${i}`, u, x, y, dx: Math.cos(a) * r * 1.3, dy: Math.sin(a) * r * 0.75 - 40, d, fill: ['#7fb2ff', '#a8cbff', '#5c97ff', '#cfe1ff'][i % 4], blur: r > 450 ? 2.5 : 0.8 }
})
const scatter = SCAT.map((s) => rect({ id: s.id, x: s.x - s.d / 2, y: s.y - s.d / 2, width: s.d, height: s.d, radius: s.d / 2, fill: s.fill, opacity: 0, blur: s.blur }))
// a few warm motes carry on along the beam to the horizon
const WARM = Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, d: 10 + i * 2 }))
const motes = WARM.map((m) => rect({ id: m.id, x: SUN[0] - m.d / 2, y: SUN[1] - m.d / 2, width: m.d, height: m.d, radius: m.d / 2, fill: C.warm, opacity: 0, blur: 2 }))

// ---- the field -------------------------------------------------------------------------------------------------
const field = group({ id: 'field' },
  rect({ id: 'pill', x: PX, y: CY - PH / 2, width: PW, height: PH, radius: PH / 2, fill: C.page, stroke: C.edge, strokeWidth: 2, shadow: { y: 4, blur: 18, color: '#1f2430', opacity: 0.08 },
    states: { horizon: { '': { x: -40, y: CY - 1, width: W + 80, height: 2, radius: 1, fill: C.light, stroke: C.light } } } }),
  path({ id: 'icon', x: PX + 34, y: CY - 13, width: 26, height: 26, d: 'M11 2a9 9 0 1 1 0 18a9 9 0 1 1 0-18ZM17.5 17.5L24 24', stroke: C.muted, strokeWidth: 3 }),
  text({ id: 'q', x: PX + 82, y: CY - 20, text: Q, font: { size: 32, weight: 400 }, fill: C.ink }),
  text({ id: 'qs', x: PX + 82, y: CY - 20, text: Q, font: { size: 32, weight: 400 }, fill: C.ink, opacity: 0 }),
  rect({ id: 'caret', x: PX + 82, y: CY - 19, width: 2.5, height: 38, fill: C.ink }))
const stage = group({ id: 'stage' }, group({ id: 'world' }, sky, ...scatter, ...motes, field), signature(C.ink))

// ---- the letters, as particles ------------------------------------------------------------------------------------
const LET = [...Q].map((ch, i) => ({ ch, i })).filter((l) => l.ch !== ' ').map((l) => ({ ...l, id: `field.qs.c${l.i}`, dx: (rnd() - 0.5) * 1100, dy: -120 - rnd() * 300, tw: rnd() }))
const blink = (from: number, to: number): Cue[] => Array.from({ length: Math.floor((to - from) / 530) }, (_, k) => at(from + k * 530, set('field.caret', 'opacity', k % 2 ? 1 : 0)))
const PENTA = [2, 4, 6, 9, 11]

const TYPE = 1000, ENTER = 3200, HORIZON = 3400, LIFT = 3700, BEAM = 5000, BACK = 8200
const picture = parallel(
  set('field.q', 'chars', 0), cursor.hide({ duration: 0 }), set('camera', 'zoom', 1.5),
  set('world', 'opacity', 0), at(0, set('world', 'opacity', 1, { duration: 500 })),
  // 0:00–0:03 an empty field; the question
  ...blink(300, TYPE),
  at(TYPE, set('field.caret', 'opacity', 1), withSound(type('field.q', Q, { interval: 78 }), note('tick', 2, 0.5))),
  ...blink(2700, ENTER),
  at(ENTER, set('field.caret', 'opacity', 1), sound(note('thock', -3, 0.5))),
  // 0:03.4 the field becomes a horizon; the atmosphere rises around it
  at(HORIZON, state('field.pill', 'horizon', { duration: 1100 }), set('field.icon', 'opacity', 0, { duration: 300 }), set('field.caret', 'opacity', 0, { duration: 200 }),
    set('sky', 'opacity', 1, { duration: 1100, ease: 'inOut' }), set('camera', 'zoom', 1, { duration: 2000, ease: [0.4, 0, 0.2, 1] }),
    sound([note('swell', -12, 0.35, { ms: 1200 }), note('pad', 2, 0.4, { ms: 4200, delay: 600 }), note('pad', 9, 0.3, { ms: 4200, delay: 600 }), note('pad', 14, 0.22, { ms: 4200, delay: 600 })])),
  // 0:03.7 the letters lift away as particles of light
  at(LIFT, set('field.q', 'opacity', 0), set('field.qs', 'opacity', 1)),
  ...LET.map((l, k) => at(LIFT + k * 45, set(l.id, 'tx', l.dx, { duration: 1600, ease: [0.3, 0, 0.2, 1] }), set(l.id, 'ty', l.dy, { duration: 1600, ease: [0.3, 0, 0.2, 1] }),
    set(l.id, 'fill', C.light, { duration: 500 }), set(l.id, 'blur', 3, { duration: 1200 }), set(l.id, 'scale', 0.8, { duration: 1400 }),
    ...(k % 3 === 0 ? [sound(note('bell', 24 + PENTA[k % 5], 0.12, { wet: 0.75, pan: l.dx / 700 }))] : []))),
  // they shimmer while the light crosses
  ...LET.flatMap((l, k) => [0, 1, 2, 3].map((j) => at(LIFT + 1800 + j * 620 + l.tw * 300, sequence(set(l.id, 'opacity', 0.45, { duration: 260 }), set(l.id, 'opacity', 1, { duration: 300 }))))),
  // 0:05 a beam of sunlight; blue scatters everywhere it passes; the warm light carries on to the horizon
  at(BEAM - 400, set('sky.sunGlow', 'opacity', 0.9, { duration: 900 }), set('sky.sunCore', 'opacity', 1, { duration: 600 })),
  at(BEAM, set('sky.beam', 'trim', 1, { duration: 1300, ease: [0.4, 0, 0.3, 1] }), set('sky.beamGlow', 'trim', 1, { duration: 1300, ease: [0.4, 0, 0.3, 1] }),
    sound([note('swell', 0, 0.45, { ms: 1300 }), note('sub', -10, 0.5, { ms: 3000 })])),
  ...SCAT.map((s, i) => at(BEAM + 120 + s.u * 1100, sequence(parallel(set(s.id, 'opacity', 1, { duration: 120 }), set(s.id, 'scale', 0.3)),
    parallel(set(s.id, 'tx', s.dx, { duration: 1800, ease: [0.1, 0.7, 0.3, 1] }), set(s.id, 'ty', s.dy, { duration: 1800, ease: [0.1, 0.7, 0.3, 1] }), set(s.id, 'scale', 1, { duration: 500 }),
      set(s.id, 'opacity', 0.75, { duration: 1800 }))),
    ...(i % 4 === 0 ? [sound(note('pluck', 26 + PENTA[i % 5] + (i % 8 === 0 ? 12 : 0), 0.13, { wet: 0.7, pan: (s.x - W / 2) / 900 }))] : []))),
  at(BEAM + 500, set('sky.blue', 'opacity', 1, { duration: 2200, ease: [0.3, 0, 0.3, 1] }), set('sky.night', 'opacity', 0.4, { duration: 2200 })),
  ...WARM.map((m, i) => at(BEAM + 200 + i * 110, set(m.id, 'opacity', 1, { duration: 150 }),
    set(m.id, 'tx', END[0] - SUN[0], { duration: 1500, ease: [0.4, 0, 0.6, 1] }), set(m.id, 'ty', END[1] - SUN[1], { duration: 1500, ease: [0.4, 0, 0.6, 1] }))),
  at(BEAM + 1500, set('sky.dusk', 'opacity', 0.55, { duration: 900, ease: 'out' }), ...WARM.map((m) => set(m.id, 'opacity', 0, { duration: 400 })), sound(note('bell', 14, 0.2, { wet: 0.7 }))),
  // 0:08 the particles find their way back and become the question again
  at(BACK, ...SCAT.map((s) => set(s.id, 'opacity', 0, { duration: 1000, ease: 'in' })),
    set('sky.beam', 'opacity', 0, { duration: 900 }), set('sky.beamGlow', 'opacity', 0, { duration: 900 }), set('sky.sunGlow', 'opacity', 0.3, { duration: 1200 }), set('sky.dusk', 'opacity', 0.2, { duration: 1200 }),
    ...[14, 11, 9, 6, 2].map((n, i) => sound(note('keys', n, 0.3, { delay: i * 170, wet: 0.5 })))),
  ...LET.map((l, k) => at(BACK + 200 + (LET.length - k) * 35, set(l.id, 'tx', 0, { duration: 1300, ease: [0.4, 0, 0.1, 1] }), set(l.id, 'ty', 0, { duration: 1300, ease: [0.4, 0, 0.1, 1] }),
    set(l.id, 'scale', 1, { duration: 1300 }), set(l.id, 'blur', 0, { duration: 1100 }), set(l.id, 'fill', C.ink, { duration: 600 }))),
  at(BACK + 900, state('field.pill', 'default', { duration: 1000 }), set('camera', 'zoom', 1.5, { duration: 1800, ease: [0.4, 0, 0.2, 1] }), set('field.icon', 'opacity', 1, { duration: 500 })),
  at(BACK + 1700, set('sky', 'opacity', 0, { duration: 800 }), sound([note('pop', 9, 0.3), note('keys', 2, 0.35, { wet: 0.5 }), note('keys', 9, 0.28, { wet: 0.5 }), note('keys', 14, 0.25, { wet: 0.55 })])),
  ...blink(BACK + 1900, 11400),
  at(11500, set('world', 'opacity', 0, { duration: 700 })),
  at(12000, sign(1000)),
)

export default production({ size: [W, H], fps: 30, background: C.page, fonts: INTER, stage, script: picture, tail: 1200 })
