// Rehearsal inspector (Phase 6): a lightweight, read-only environment around the player. Not an editor.
// Preview + scrubber (the player itself), cue markers on a timeline, toggleable overlays (prop bounds,
// named anchors, camera frame / world view), the active cues at t, a node inspector and the diagnostics.
// Everything is derived from the compiled production through evaluate(), the same path as export.
import { UIProduction } from './player'
import { evaluate } from './timeline'
import { lanes, nodesAt, worldView } from './rehearse'
import type { Box, Compiled } from './model'

if (!customElements.get('ui-production')) customElements.define('ui-production', UIProduction)

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)!
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const fmt = (ms: number) => `${(ms / 1000).toFixed(2)}s`
const n1 = (v: number) => Math.round(v * 10) / 10


export function mount(c: Compiled, o: { assets?: string } = {}) {
  const [W, H] = c.size
  const player = $<UIProduction>('ui-production')
  if (o.assets) player.setAttribute('assets', o.assets)
  const overlay = $<SVGSVGElement>('#overlay')
  overlay.setAttribute('viewBox', `0 0 ${W} ${H}`)
  $<HTMLElement>('#stagewrap').style.setProperty('--ar', `${W} / ${H}`)
  const opts = { bounds: $<HTMLInputElement>('#o-bounds'), anchors: $<HTMLInputElement>('#o-anchors'), camera: $<HTMLInputElement>('#o-camera') }
  let selected: string | undefined, hover: string | undefined
  const world = worldView(c)
  player.production = c

  // ---- timeline with cue markers
  const laid = lanes(c.cues)
  const nLanes = Math.max(1, ...laid.map((q) => q.lane + 1)), LH = 18
  const tl = $<SVGSVGElement>('#timeline')
  tl.setAttribute('viewBox', `0 0 1000 ${nLanes * LH + 14}`)
  const x = (t: number) => (t / c.duration) * 1000
  tl.innerHTML = `${laid.map((q) => `<g class="cue" data-t="${q.t0}" data-cue="${q.id}" tabindex="0" role="button" aria-label="${esc(`${q.action} ${q.target ?? ''} at ${fmt(q.t0)}`)}">
      <rect x="${x(q.t0)}" y="${q.lane * LH + 12}" width="${Math.max(2, x(q.t1) - x(q.t0))}" height="${LH - 4}" rx="3"/>
      <text x="${x(q.t0) + 3}" y="${q.lane * LH + 24}">${esc(q.action)}${q.target ? ` ${esc(q.target.split('.').at(-1)!)}` : ''}</text>
      <title>${esc(`${q.id} ${q.action} ${q.target ?? ''} · ${fmt(q.t0)}–${fmt(q.t1)}`)}</title></g>`).join('')}
    ${Array.from({ length: Math.floor(c.duration / 1000) + 1 }, (_, s) => `<text class="tick" x="${x(s * 1000) + 2}" y="9">${s}s</text>`).join('')}
    <line id="playhead" y1="0" y2="${nLanes * LH + 14}"/>`
  const seekTo = (t: number) => { player.pause(); player.seek(t) }
  tl.addEventListener('click', (e) => {
    const g = (e.target as Element).closest('.cue')
    if (g) return seekTo(+g.getAttribute('data-t')!)
    const r = tl.getBoundingClientRect()
    seekTo(((e.clientX - r.left) / r.width) * c.duration)
  })
  tl.addEventListener('keydown', (e) => { const g = (e.target as Element).closest('.cue'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); seekTo(+g.getAttribute('data-t')!) } })

  // ---- diagnostics
  $('#diagnostics').innerHTML = c.diagnostics.length
    ? c.diagnostics.map((d) => `<li class="${d.level}" data-path="${esc(d.path ?? '')}"><b>${esc(d.code)}</b> ${esc(d.message)}</li>`).join('')
    : '<li class="ok">No warnings or errors.</li>'
  $('#diagnostics').addEventListener('click', (e) => {
    const p = (e.target as Element).closest('li')?.getAttribute('data-path')
    if (p && c.cues.length) { selected = [...nodesAt(c, 0).nodes].find((n) => n.id === p || n.id.endsWith(`.${p}`))?.id ?? selected; draw() }
  })

  // ---- overlays (stage space → view space through the camera, unless in world view)
  const draw = () => {
    const t = player.currentTime
    const { nodes, camera } = nodesAt(c, t)
    const worldOn = opts.camera.checked
    if ((player.production === world) !== worldOn) { player.production = worldOn ? world : c; player.pause(); player.seek(t) }
    const z = worldOn ? 1 : camera.zoom, cx = worldOn ? W / 2 : camera.cx, cy = worldOn ? H / 2 : camera.cy
    const view = (b: Box) => ({ x: (b.x - cx) * z + W / 2, y: (b.y - cy) * z + H / 2, w: b.w * z, h: b.h * z })
    const shown = nodes.filter((n) => n.o > 0.01)
    let svg = ''
    if (opts.bounds.checked) for (const n of shown) {
      const b = n.screen ? n.box : view(n.box)
      svg += `<rect class="bound${n.id === hover ? ' hover' : ''}${n.id === selected ? ' sel' : ''}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`
    }
    if (opts.anchors.checked) for (const n of shown) {
      if (!n.id.includes('.') && n.node.children.length === 0) continue
      const b = n.screen ? n.box : view(n.box), px = b.x + b.w / 2, py = b.y + b.h / 2
      svg += `<circle class="anchor" cx="${px}" cy="${py}" r="3.5"/><text class="alabel" x="${px + 6}" y="${py - 5}">${esc(n.id.split('.').at(-1)!)}</text>`
    }
    if (worldOn) { // the camera's viewport, drawn in the stage
      const fw = W / camera.zoom, fh = H / camera.zoom
      svg += `<rect class="frame" x="${camera.cx - fw / 2}" y="${camera.cy - fh / 2}" width="${fw}" height="${fh}"/><text class="flabel" x="${camera.cx - fw / 2 + 6}" y="${camera.cy - fh / 2 + 16}">camera ×${n1(camera.zoom)}</text>`
    }
    const focus = nodes.find((n) => n.id === (hover ?? selected))
    if (focus) { const b = focus.screen ? focus.box : view(focus.box); svg += `<text class="tip" x="${b.x}" y="${Math.max(12, b.y - 6)}">${esc(focus.id)}</text>` }
    overlay.innerHTML = svg
    // playhead, active cues, inspector
    tl.querySelector('#playhead')!.setAttribute('x1', String(x(t)))
    tl.querySelector('#playhead')!.setAttribute('x2', String(x(t)))
    const active = evaluate(c, t).active
    tl.querySelectorAll('.cue').forEach((g) => g.classList.toggle('on', active.some((q) => q.id === g.getAttribute('data-cue'))))
    $('#t').textContent = `${fmt(t)} · camera (${n1(camera.cx)}, ${n1(camera.cy)}) ×${n1(camera.zoom)}`
    $('#active').innerHTML = active.length ? active.map((q) => `<li><b>${esc(q.action)}</b> ${esc(q.target ?? '')} <span>${fmt(q.t0)}–${fmt(q.t1)}</span></li>`).join('') : '<li class="ok">none</li>'
    const sel = nodes.find((n) => n.id === selected)
    $('#node').innerHTML = sel ? `<b>${esc(sel.id)}</b><br>box ${n1(sel.box.x)}, ${n1(sel.box.y)} · ${n1(sel.box.w)}×${n1(sel.box.h)}<br>opacity ${n1(sel.o)}${sel.node.states ? `<br>states: ${esc(Object.keys(sel.node.states).join(', '))}` : ''}` : 'Click a bound on the stage to inspect it.'
  }
  // hit-testing: the smallest visible box under the pointer
  const hit = (e: MouseEvent) => {
    const r = overlay.getBoundingClientRect(), t = player.currentTime
    const { nodes, camera } = nodesAt(c, t)
    const worldOn = opts.camera.checked, z = worldOn ? 1 : camera.zoom, cx = worldOn ? W / 2 : camera.cx, cy = worldOn ? H / 2 : camera.cy
    const sx = ((e.clientX - r.left) / r.width) * W, sy = ((e.clientY - r.top) / r.height) * H
    const px = (sx - W / 2) / z + cx, py = (sy - H / 2) / z + cy
    return nodes.filter((n) => { const [qx, qy] = n.screen ? [sx, sy] : [px, py]; return n.o > 0.01 && qx >= n.box.x && qx <= n.box.x + n.box.w && qy >= n.box.y && qy <= n.box.y + n.box.h }).sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)[0]?.id
  }
  overlay.addEventListener('mousemove', (e) => { const h = hit(e); if (h !== hover) { hover = h; draw() } })
  overlay.addEventListener('mouseleave', () => { hover = undefined; draw() })
  overlay.addEventListener('click', (e) => { selected = hit(e); draw() })
  for (const box of Object.values(opts)) box.addEventListener('change', draw)
  player.addEventListener('timeupdate', draw)
  draw()
  return { draw, player }
}

// Boot from ?src=…, or a file picked from disk.
if (typeof document !== 'undefined' && document.querySelector('#inspector')) {
  const params = new URLSearchParams(location.search)
  const src = params.get('src')
  const assets = params.get('assets') ?? '/'
  const boot = (c: Compiled) => { $('#title').textContent = params.get('title') ?? src ?? 'production'; ;(window as unknown as { inspector: unknown }).inspector = mount(c, { assets }) }
  if (src) fetch(src).then((r) => r.json()).then(boot)
  $<HTMLInputElement>('#file').addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (f) boot(JSON.parse(await f.text()))
  })
}
