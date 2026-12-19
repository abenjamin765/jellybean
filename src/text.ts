// Text metrics from the font files themselves (fontkit), so layout never depends on a browser.
// ADR 0001: fontkit widths match Chromium to ≤0.01 px for the bundled Inter.
import * as fontkit from 'fontkit'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Font } from './model'

export interface FontSpec { size: number; weight?: number; family?: string; lineHeight?: number }
export interface Measurer {
  /** Prefix advances: result[i] = width of graphemes[0..i). Length = graphemes.length + 1. */
  advances(graphemes: string[], font: FontSpec): number[]
  /** Ascent and descent in px (descent positive). */
  vmetrics(font: FontSpec): { ascent: number; descent: number }
  /** Glyph outlines of a run as an SVG path in px, origin at the baseline start (same shaping as `advances`). */
  outline(text: string, font: FontSpec): string
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
export const graphemes = (s: string) => Array.from(segmenter.segment(s), (g) => g.segment)

export function createMeasurer(fonts: Font[], baseDir: string): Measurer {
  const loaded = fonts.map((f) => ({ ...f, face: fontkit.create(readFileSync(resolve(baseDir, f.src))) as fontkit.Font }))
  const pick = (spec: FontSpec) => {
    const family = spec.family ?? loaded[0]?.family
    const weight = spec.weight ?? 400
    const same = loaded.filter((f) => f.family === family)
    if (!same.length) throw new Error(`font family "${family}" is not in the production's fonts`)
    return same.reduce((a, b) => (Math.abs(b.weight - weight) < Math.abs(a.weight - weight) ? b : a)).face
  }
  return {
    advances(gs, spec) {
      const face = pick(spec)
      const k = spec.size / face.unitsPerEm
      const out = [0]
      // Re-layout each prefix so kerning/ligatures at the boundary match the full run.
      for (let i = 1; i <= gs.length; i++) out.push(face.layout(gs.slice(0, i).join('')).advanceWidth * k)
      return out
    },
    outline(text, spec) {
      const face = pick(spec)
      const k = spec.size / face.unitsPerEm
      const run = face.layout(text)
      let x = 0, d = ''
      run.glyphs.forEach((g, i) => {
        const p = run.positions[i]
        d += (g.path as any).scale(k, -k).translate((x + p.xOffset) * k, -p.yOffset * k).toSVG()
        x += p.xAdvance
      })
      return d
    },
    vmetrics(spec) {
      const face = pick(spec)
      const k = spec.size / face.unitsPerEm
      return { ascent: face.ascent * k, descent: -face.descent * k }
    },
  }
}
