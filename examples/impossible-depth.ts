// "The impossible interface", cinematic cut for the WebGL depth renderer: the same scene and beats, plus depth.
// The app explodes into floating layers as the camera swings around it, collapses flat for the impossible moves
// (morphs and the drag happen on one plane), and the plan card lifts off the desk at the end.
// The SVG renderer plays it flat (z and orbit are ignored there).
import { camera, cursor, morph, parallel, production, reveal, sequence, set, state, wait } from '../src/author'
import { INTER, theme } from '../src/props'
import { headline, stage, win } from './impossible'

const LAYERS = { headline: 220, 'app.main.cmd': 130, 'app.main.home': 60, 'app.main.footer': 95 } as const
const depth = (k: number, duration: number) => parallel(...Object.entries(LAYERS).map(([id, z]) => set(id, 'z', z * k, { duration, ease: 'house' })))

export default production({
  size: [1280, 720], fps: 60, background: theme.canvas, fonts: INTER, tail: 900,
  stage,
  script: sequence(
    wait(200),
    parallel(
      sequence(reveal(headline, { by: 'word', stagger: 70 }), reveal(win, { from: 'scale' })),
      sequence(wait(500), parallel(camera.orbit({ yaw: 24, pitch: 16, duration: 1600 }), depth(1, 1600))),
    ),
    wait(700),
    parallel(camera.orbit({ yaw: 0, pitch: 0, duration: 900 }), depth(0, 900)), // flat again for the impossible moves
    // 1. the last word of the headline drops into the command field
    morph('headline.w3', 'cmd.word', { duration: 1000 }),
    wait(300),
    // 2. the button becomes the page
    cursor.click('upgrade'),
    parallel(state('main', 'plans', { duration: 900 }), morph('upgrade', 'pricing', { duration: 900 })),
    wait(400),
    // 3. a plan is pulled out through the window's edge and lands on the desktop, then lifts off it
    parallel(cursor.drag('pro', 'widget', { carry: true, duration: 1200 }), camera.fit(['app', 'widget'], { pad: 40, duration: 1200 })),
    parallel(camera.orbit({ yaw: -22, pitch: 12, duration: 1300 }), set('widget', 'z', 180, { duration: 1300, ease: 'house' })),
    wait(700),
    parallel(camera.reset({ duration: 1100 }), set('widget', 'z', 0, { duration: 1100, ease: 'house' })),
  ),
})
