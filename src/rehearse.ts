// Pure, DOM-free model behind the rehearsal inspector (testable in Node).
import { evaluate } from './timeline'
import { boxAt } from './render-svg'
import type { Box, Compiled, CueInfo, Resolved } from './model'

/** Named nodes only (anonymous wrappers and word splits are implementation detail). */
const named = (id: string) => !/(^|\.)_\d+/.test(id) && !/\.w\d+$/.test(id)

/** Greedy lane packing so overlapping cues stack instead of hiding each other. */
export function lanes(cues: CueInfo[]) {
  const ends: number[] = []
  return cues.map((q) => {
    let lane = ends.findIndex((e) => e <= q.t0)
    if (lane < 0) lane = ends.push(0) - 1
    ends[lane] = Math.max(q.t1, q.t0 + 1)
    return { ...q, lane }
  })
}

/** Every named node with its box and effective opacity at t (ancestors included), in stage space. */
export function nodesAt(c: Compiled, t: number) {
  const v = evaluate(c, t).values
  const out: { id: string; box: Box; o: number; node: Resolved; screen: boolean }[] = []
  const num = (k: string, d: number) => (typeof v[k] === 'number' ? (v[k] as number) : d)
  const walk = (n: Resolved, o: number, screen = !!n.screen) => {
    const own = o * num(`${n.id}:opacity`, n.opacity ?? 1) * num(`${n.id}:vis`, n.hidden ? 0 : 1) * num(`${n.id}:so`, 1)
    if (n.id !== 'stage' && named(n.id)) out.push({ id: n.id, box: boxAt(n, v), o: own, node: n, screen })
    for (const ch of n.children) walk(ch, own, screen || !!ch.screen)
  }
  walk(c.scene, 1)
  return { nodes: out, camera: { cx: num('camera:cx', c.size[0] / 2), cy: num('camera:cy', c.size[1] / 2), zoom: num('camera:zoom', 1) }, values: v }
}

/** The same production without camera motion: the "world view" in which the camera frame is drawn. */
export const worldView = (c: Compiled): Compiled => ({ ...c, tracks: Object.fromEntries(Object.entries(c.tracks).filter(([k]) => !k.startsWith('camera:'))) })
