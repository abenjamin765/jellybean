import { Search } from 'lucide-react'
import { Camera, Collapse, Field, Stage, type Act, type Rect } from './kit'
import './demo.css'

// Baseline story: headline, search panel, cursor clicks the field, types a
// query, three results reveal, camera pushes in on the first, cursor clicks it.
type S = { shown: boolean; focused: boolean; query: string; results: number; picked: boolean; focus: Rect | null }
const initial: S = { shown: false, focused: false, query: '', results: 0, picked: false, focus: null }
const RESULTS = ['Q3 quarterly report.pdf', 'Quarterly planning — notes', 'Report template']

async function script(a: Act<S>) {
  await a.wait(300)
  await a.set({ shown: true })
  await a.wait(700)
  await a.click('search')
  await a.set({ focused: true })
  await a.type('query', 'quarterly report', { interval: 55 })
  await a.wait(200)
  await a.stagger([1, 2, 3], (n) => a.set({ results: n }), 120)
  await a.wait(500)
  await a.set({ focus: a.rect('result-0', { layout: true }) })
  await a.wait(1100)
  await a.click('result-0')
  await a.set({ picked: true })
  await a.wait(700)
  await a.set({ focus: null })
  await a.wait(1400)
}

export function SearchDemo() {
  return (
    <Stage width={1280} height={720} initial={initial} script={script} play="once" cursor={{ at: { x: 1100, y: 640 } }}>
      {(s) => (
        <Camera focus={s.focus} max={1.6}>
          <div className="sd-scene">
            <h1 className="sd-headline" data-show={s.shown || undefined}>Find anything.</h1>
            <div className="sd-panel" data-show={s.shown || undefined}>
              <Field value={s.query} placeholder="Search your workspace" focused={s.focused} leading={<Search size={18} />} box={{ 'data-target': 'search', 'data-cursor': 'ibeam' }} />
              <div className="sd-results">
                {RESULTS.map((r, i) => (
                  <Collapse key={r} open={s.results > i}>
                    <div className="sd-row" data-target={`result-${i}`} data-picked={(s.picked && i === 0) || undefined}>{r}</div>
                  </Collapse>
                ))}
              </div>
            </div>
          </div>
        </Camera>
      )}
    </Stage>
  )
}
