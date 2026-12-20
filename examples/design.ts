// Designing in a design tool: pick the rectangle tool, drag out a box (live W × H label), pull the corner-radius
// handle to round it, then switch to the text tool, click and type a headline. Generic chrome, no product's branding.
import { camera, column, cursor, group, parallel, path, production, rect, reveal, row, selection, sequence, set, state, text, type, wait } from '../src/author'
import { INTER } from '../src/props'

const ACCENT = '#2f80ed'
const tool = (id: string, d: string) => rect({ id, width: 40, height: 40, radius: 9, fill: '#ffffff',
  states: { active: { '': { fill: ACCENT }, icon: { stroke: '#ffffff' } } } },
  path({ id: 'icon', x: 10, y: 10, width: 20, height: 20, d, stroke: '#2b2d36', strokeWidth: 1.8 }))
const tools = row({ id: 'tools', kind: 'rect', x: 520, y: 640, pad: 6, gap: 4, radius: 14, fill: '#ffffff', shadow: { y: 6, blur: 20, color: '#0b1020', opacity: 0.14 } },
  tool('move', 'M5 3L5 16L8.5 12.5L11 18L13 17L10.5 11.5L15 11.5Z'),
  tool('rect', 'M3.5 3.5H16.5V16.5H3.5Z'),
  tool('text', 'M4 4.5H16M10 4.5V16'))

const layerRow = (id: string, label: string) => row({ id, width: 'fill', pad: [8, 10, 8, 10], gap: 10, align: 'center', opacity: 0 },
  rect({ width: 12, height: 12, radius: 2, stroke: '#8a8fa3', strokeWidth: 1.5 }),
  text({ text: label, font: { size: 13, weight: 500 }, fill: '#2b2d36' }))
const layers = column({ id: 'layers', kind: 'rect', x: 0, y: 0, width: 220, height: 720, pad: [20, 12, 20, 12], gap: 4, fill: '#ffffff', stroke: '#e6e8ef', strokeWidth: 1 },
  text({ text: 'Layers', font: { size: 13, weight: 600 }, fill: '#2b2d36' }),
  rect({ width: 1, height: 8 }),
  layerRow('l-rect', 'Rectangle'),
  layerRow('l-text', 'Hello world'))

// the canvas: the box to draw, and a text layer (empty until typed) with its caret
const box = rect({ id: 'box', x: 440, y: 150, width: 540, height: 300, fill: '#d9d9d9', radius: 0 })
const words = group({ id: 'words', x: 523, y: 262 },
  text({ id: 'label', text: '', font: { size: 64, weight: 700 }, fill: '#111111' }),
  rect({ id: 'caret', x: 1, y: 4, width: 2, height: 70, fill: ACCENT, opacity: 0 }))

export default production({
  size: [1280, 720],
  fonts: INTER,
  background: '#f3f3f5',
  stage: group({ id: 'stage' },
    box, words,
    selection('box-sel', 'box', { radius: true }),
    selection('text-sel', 'words.label', { handles: false, size: false, opacity: 0 }),
    layers, tools),
  script: sequence(
    state('move', 'active', { duration: 0 }),
    wait(400),
    // rectangle tool, then drag out the box
    cursor.click('rect', { pulse: true }), parallel(state('rect', 'active'), state('move', 'default')),
    cursor.shape('cross'),
    cursor.draw('box', { duration: 1100 }),
    cursor.shape('arrow'),
    parallel(state('rect', 'default'), state('move', 'active'), reveal('l-rect', { from: 'fade', duration: 300 })),
    wait(300),
    // closer on the corner, then pull the radius handle in
    camera.fit('box', { maxZoom: 1.35, pad: 40, duration: 900 }),
    cursor.round('box', 56, { duration: 900 }),
    wait(300),
    camera.reset({ duration: 900 }),
    // text tool: click, type
    cursor.click('text', { pulse: true }), parallel(state('text', 'active'), state('move', 'default'), set('box-sel', 'opacity', 0, { duration: 150 })),
    cursor.shape('text'),
    cursor.click('words.label', { pulse: true }),
    parallel(set('text-sel', 'opacity', 1), set('words.caret', 'opacity', 1), reveal('l-text', { from: 'fade', duration: 300 })),
    type('words.label', 'Hello world', { interval: 75 }),
    wait(700),
    cursor.shape('arrow'),
    parallel(state('text', 'default'), state('move', 'active'), set('words.caret', 'opacity', 0), cursor.move('tools', { duration: 700 })),
  ),
})
