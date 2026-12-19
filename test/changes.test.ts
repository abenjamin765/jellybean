// Phase 4 / H04: the brief's representative changes, applied to unchanged choreography.
// Each test records whether the change works automatically or what it reports instead (docs/STATUS.md).
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assertValid, compile } from '../src/compile'
import { evaluate } from '../src/timeline'
import { boxAt } from '../src/render-svg'
import { index } from '../src/layout'
import { renderMP4, renderPNG } from '../src/export'
import { column, cursor, production, rect, reveal, row, sequence, state } from '../src/author'
import { INTER, Results } from '../src/props'
import follow from '../examples/follow'
import type { Compiled } from '../src/model'

const baseDir = new URL('..', import.meta.url).pathname
const find = (c: Compiled, suffix: string) => [...index(c.scene)].find(([id]) => id === suffix || id.endsWith(`.${suffix}`))![1]
const choreography = (c: Compiled) => c.cues.map((q) => `${q.action}:${q.target ?? ''}`)
const pressAt = (c: Compiled) => { const q = c.cues.find((x) => x.action === 'click')!; return evaluate(c, q.t1 - 150).values }
const center = (c: Compiled, id: string, t: number) => { const b = boxAt(find(c, id), evaluate(c, t).values); return [b.x + b.w / 2, b.y + b.h / 2] }

describe('representative changes (automatic unless noted)', () => {
  const base = assertValid(compile(follow, { baseDir }))

  it('longer headline: re-measured and re-laid-out; a headline wider than the stage is reported', () => {
    const longer = assertValid(compile(follow, { baseDir, params: { headline: 'Follow one order from click to doorstep.' } }))
    expect(find(longer, 'headline').box.w).toBeGreaterThan(find(base, 'headline').box.w * 1.5)
    expect(choreography(longer)).toEqual(choreography(base))
    const tooLong = compile(follow, { baseDir, params: { headline: 'Follow one single order all the way from the first click to the customer’s doorstep.' } })
    expect(tooLong.diagnostics.map((d) => d.code)).toContain('overflow')
  })

  it('resized or moved target: the cursor still lands on it', () => {
    const make = (x: number, w: number) => assertValid(compile(production({
      size: [800, 400], fonts: INTER,
      stage: column({ pad: 40, gap: 0 }, row({ height: 44, width: 'fill' }, rect({ width: x, height: 1 }), rect({ id: 'publish', width: w, height: 44, radius: 10, fill: '#6d5dfc' }))),
      script: sequence(reveal('publish'), cursor.click('publish')),
    }), { baseDir }))
    const moved = [make(0, 120), make(420, 220)]
    expect(center(moved[1], 'publish', 0)[0] - center(moved[0], 'publish', 0)[0]).toBe(470)
    for (const c of moved) {
      const v = pressAt(c), [cx, cy] = center(c, 'publish', 0)
      expect([v['cursor:x'], v['cursor:y']]).toEqual([cx, cy])
    }
  })

  it('replaced collection contents: rows re-lay-out and cues on surviving rows still resolve; a cue on a row that is gone fails validation', () => {
    const make = (items: string[], row: number) => compile(production({
      size: [800, 600], fonts: INTER, stage: column({ pad: 40 }, Results({ id: 'res', items })),
      script: sequence(reveal('res'), cursor.click(`res.r${row}`), state(`res.r${row}`, 'picked')),
    }), { baseDir })
    const a = assertValid(make(['Alpha', 'Beta'], 1))
    const b = assertValid(make(['A much longer first result label', 'Two', 'Three', 'Four', 'Five'], 1))
    expect(find(b, 'res').box.h).toBeGreaterThan(find(a, 'res').box.h * 2)
    expect(choreography(b)).toEqual(choreography(a))
    expect(make(['Only one'], 1).diagnostics.map((d) => d.code)).toContain('missing-target')
  })

  it('theme change: paint only, identical geometry and timing', () => {
    const dark = assertValid(compile(follow, { baseDir, params: JSON.parse(readFileSync(join(baseDir, 'examples/brands/fernhill.json'), 'utf8')) }))
    expect(choreography(dark)).toEqual(choreography(base))
    expect(find(dark, 'card.detail.fulfill').fill).toBe('#2bc79f')
    const darkPlain = assertValid(compile(follow, { baseDir, params: { canvas: '#0d0f14', surface: '#1b1f2a', ink: '#f2f3f7' } }))
    expect(darkPlain.duration).toBe(base.duration)
    expect([...index(darkPlain.scene)].map(([, n]) => n.box)).toEqual([...index(base.scene)].map(([, n]) => n.box))
  })

  it('output size, same aspect: frames re-render at the new size (PNG, MP4)', async () => {
    const small = assertValid(compile(production({ size: [320, 180], fps: 10, fonts: INTER, tail: 100, stage: row({ pad: 20 }, rect({ id: 'b', width: 100, height: 40, fill: '#6d5dfc' })), script: reveal('b') }), { baseDir }))
    const png = renderPNG(small, 500, baseDir, 640)
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([640, 360])
    const file = join(mkdtempSync(join(tmpdir(), 'size-')), 'x.mp4')
    await renderMP4(small, file, baseDir, { width: 640, workers: 2 })
    expect(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim()).toBe('640,360')
  })

  it('output size, new aspect: NOT automatic — the stage re-lays-out at native pixel size; overflow is reported when it no longer fits', () => {
    const square = compile({ ...follow, size: [1080, 1080] }, { baseDir })
    expect(square.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    expect(choreography(square)).toEqual(choreography(base))
    const portrait = compile({ ...follow, size: [720, 1280] }, { baseDir })
    expect(portrait.diagnostics.map((d) => d.code)).toContain('overflow')
  })
})
