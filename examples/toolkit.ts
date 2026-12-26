// The Little Moments follow-up in one short film: a shared beat grid, named cursors that hold on and move in their own
// way, light that adds (`blend`), a resize about the centre, solids (`extrude`) and a camera that aims at a raised one.
//   pnpm export examples/toolkit.ts --mp4 --depth --out out/toolkit
import { camera, cursor, grid, group, parallel, path, production, rect, set, sound, text, wait } from '../src/author'
import { INTER } from '../src/props'

const b = grid(100) // one tempo for the picture and the music
const C = { page: '#e9e6df', ink: '#22252e', road: '#dcd8cf', teal: '#12a594', pink: '#d43f8d' }
const HEART = 'M60 105S22 82 12 59C4 41 14 20 34 20c11 0 18 6 26 15 7-9 14-15 25-15 20 0 31 21 23 39C97 82 60 105 60 105Z'

// a small town: each building stands on the page, as tall as its `extrude`
const TOWN: [number, number, number, number, number, string][] = [
  [330, 150, 130, 90, 60, '#f4efe4'], [490, 150, 90, 120, 130, '#f0c9a8'], [330, 280, 100, 130, 100, '#c9d8d2'], [760, 160, 120, 90, 90, '#dfe3ea'],
  [900, 150, 80, 150, 50, '#f4efe4'], [790, 440, 150, 90, 70, '#f0c9a8'], [340, 460, 150, 80, 45, '#dfe3ea'], [540, 500, 90, 90, 120, '#c9d8d2']]
const town = TOWN.map(([x, y, w, h, t, fill], i) => rect({ id: `t${i}`, x, y, width: w, height: h, radius: i % 3 ? 4 : 18, fill, z: 0, extrude: t }))
const stage = group({ id: 'stage' }, group({ id: 'world' },
  rect({ id: 'road', x: 0, y: 420, width: 1280, height: 14, fill: C.road }), rect({ id: 'road2', x: 640, y: 0, width: 14, height: 720, fill: C.road }),
  rect({ id: 'plaza', x: 600, y: 290, width: 100, height: 100, radius: 50, fill: '#cfe3d6' }),
  ...town,
  path({ id: 'heart', x: 590, y: 280, width: 120, height: 120, d: HEART, fill: '#ff6a80', z: 0, extrude: 34, opacity: 0 }),
  rect({ id: 'glow', x: 560, y: 250, width: 180, height: 180, radius: 90, fill: 'radial(#ffb27acc, #ffb27a00)', blend: 'screen', opacity: 0 }),
  rect({ id: 'card', x: 130, y: 330, width: 130, height: 56, radius: 12, fill: C.ink }, text({ id: 'label', x: 30, y: 16, text: 'Market', font: { size: 19, weight: 600 }, fill: '#fff' }))))

export default production({
  size: [1280, 720], fps: 30, background: C.page, fonts: INTER, tail: 600,
  cursors: { mika: { color: C.teal, label: 'Mika', start: [80, 600], ease: [0.45, 0, 0.25, 1] }, ren: { color: C.pink, label: 'Ren', start: [1180, 640], ease: { x: [0.3, 1.35, 0.5, 1], y: 'out' } } },
  stage,
  script: parallel(
    cursor.hide({ duration: 0 }),
    // the plaza opens from its centre on the first beats
    b.at(1, set('plaza', 'width', 170, { duration: b.len(1), ease: 'settle', anchor: 'center' }), set('plaza', 'height', 170, { duration: b.len(1), ease: 'settle', anchor: 'center' }), set('plaza', 'radius', 85, { duration: b.len(1), ease: 'settle' })),
    // buildings rise, one per half beat, each on its own note
    b.every(2, 6, 0.5, (_, k) => parallel(set(`t${k}`, 'z', TOWN[k][4], { duration: b.len(1), ease: 'settle' }), sound({ voice: 'pluck', note: [0, 4, 7, 9, 12, 16, 19, 24][k], gain: 0.5 }))),
    b.every(0, 16, 1, (n) => sound({ voice: 'kick', gain: n % 4 ? 0.3 : 0.6 })),
    b.at(1, camera.orbit({ yaw: 24, pitch: -34, duration: b.len(6), ease: 'inOut' })),
    // Mika carries the market sign; Ren wanders in with an overshoot
    b.at(0, cursor.show({ who: 'mika' }), cursor.move('card', { who: 'mika', duration: b.len(2) })),
    b.at(3, cursor.hold('card', b.len(3), { who: 'mika' }), set('card', 'tx', 40, { duration: b.len(3) }), set('card', 'ty', 230, { duration: b.len(3), ease: 'out' })),
    b.at(4, cursor.show({ who: 'ren' }), cursor.move('t5', { who: 'ren', duration: b.len(1.5) })),
    // the heart lifts off the plaza; the camera aims at it, not at the ground under it
    b.at(8, set('heart', 'opacity', 1, { duration: 150 }), set('heart', 'z', 190, { duration: b.len(4), ease: 'inOut' }), set('glow', 'opacity', 1, { duration: b.len(2) }),
      camera.fit('heart', { raised: true, pad: 130, yaw: -26, pitch: -30, duration: b.len(4), ease: 'inOut' }), sound([{ voice: 'pad', note: 5, ms: 2400 }, { voice: 'bell', note: 12, gain: 0.5 }])),
    b.at(13, camera.reset({ duration: b.len(2.5) })),
    wait(b(16)),
  ),
})
