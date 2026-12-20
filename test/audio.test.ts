// Audio: sound events compile onto the timeline at each cue's moment of impact, synthesize deterministically,
// and land in video exports.
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { compile } from '../src/compile'
import { RATE, renderAudio } from '../src/audio'
import { renderVideo } from '../src/export'
import { beat, column, cursor, production, rect, reveal, sequence, sound, text, type, wait, withSound } from '../src/author'
import { INTER } from '../src/props'

const src = (tempo?: number) => production({
  size: [320, 180], fps: 30, fonts: INTER, tail: 300, ...(tempo && { direction: { name: 'x', tempo } }),
  stage: column({ id: 'col', pad: 20, gap: 10 }, text({ id: 'head', text: 'One two three', font: { size: 20 } }), rect({ id: 'btn', width: 80, height: 30, fill: '#ddd' }),
    text({ id: 'out', text: '', font: { size: 14 } })),
  script: sequence(
    sound('pop'),
    withSound(reveal('head', { by: 'word', stagger: 100 }), 'tick'),
    withSound(cursor.click('btn'), { voice: 'tap', note: 3 }),
    withSound(type('out', 'ab c'), 'tick'),
    wait(100),
    beat(50, 'x.x', 'hat'),
  ),
})

describe('audio', () => {
  const c = compile(src(), { baseDir: '.' })
  it('compiles cleanly', () => expect(c.diagnostics).toEqual([]))

  it('places sounds at impact: each word, the click press, each non-space key, beat steps', () => {
    const by = (v: string) => c.audio!.filter((e) => e.voice === v).map((e) => e.t)
    expect(by('pop')).toEqual([0])
    const words = c.cues.find((q) => q.action === 'reveal')!
    expect(by('tick').slice(0, 3)).toEqual([words.t0, words.t0 + 100, words.t0 + 200])
    expect(by('tick')).toHaveLength(3 + 3) // 3 words + 'a', 'b', 'c' (the space is silent)
    const press = c.tracks['cursor:press'].segments[0].t0
    expect(by('tap')).toHaveLength(1); expect(Math.abs(by('tap')[0] - press)).toBeLessThan(1)
    expect(c.audio!.find((e) => e.voice === 'tap')!.note).toBe(3)
    const h = by('hat'); expect(h[1] - h[0]).toBe(100)
  })

  it('scales with tempo', () => {
    const slow = compile(src(2), { baseDir: '.' })
    expect(slow.audio!.map((e) => e.t)).toEqual(c.audio!.map((e) => +(e.t * 2).toFixed(3)))
  })

  it('synthesizes the same PCM every time, exactly as long as the film, peaking below full scale', () => {
    const a = renderAudio(c), b = renderAudio(c)
    expect(Buffer.from(a.buffer).equals(Buffer.from(b.buffer))).toBe(true)
    expect(a.length).toBe(2 * Math.ceil((c.duration / 1000) * RATE))
    const peak = a.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
    expect(peak).toBeGreaterThan(0.5); expect(peak).toBeLessThan(0.9)
    // silence before the first sound would be wrong here: the pop is at 0
    expect(Math.max(...Array.from(a.subarray(0, 2000), Math.abs))).toBeGreaterThan(0.05)
  })

  it('is muxed into MP4 and WebM', async () => {
    mkdirSync('out/test-audio', { recursive: true })
    for (const format of ['mp4', 'webm'] as const) {
      const f = `out/test-audio/a.${format}`
      await renderVideo(c, f, '.', { format, workers: 1 })
      const streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', f]).toString().trim().split('\n')
      expect(streams.sort()).toEqual(['audio', 'video'])
    }
  }, 60_000)
})
