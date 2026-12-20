// Text metrics from the font files themselves (fontkit), so layout never depends on a browser.
// ADR 0001: fontkit widths match Chromium to ≤0.01 px for the bundled Inter.
import * as fontkit from 'fontkit'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Font } from './model'
import { assetPath } from './asset'

export interface FontSpec { size: number; weight?: number; style?: 'normal' | 'italic'; family?: string; lineHeight?: number; letterSpacing?: number }
export interface Measurer {
  /** Prefix advances: result[i] = width of graphemes[0..i). Length = graphemes.length + 1. */
  advances(graphemes: string[], font: FontSpec): number[]
  /** Ascent and descent in px (descent positive). */
  vmetrics(font: FontSpec): { ascent: number; descent: number }
  /** Glyph outlines of a run as an SVG path in px, origin at the baseline start (same shaping as `advances`). */
  outline(text: string, font: FontSpec): string
  /** The family name inside the font file that `font` resolves to (what non-browser renderers match on). */
  fileFamily(font: FontSpec): string
  /** Graphemes the resolved face has no glyph for. */
  missing(text: string, font: FontSpec): string[]
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
export const graphemes = (s: string) => Array.from(segmenter.segment(s), (g) => g.segment)

/** `read` supplies a font file's bytes by its `src` (the browser compiler passes fetched fonts). */
export function createMeasurer(fonts: Font[], baseDir: string, read: (src: string) => Uint8Array = (src) => readFileSync(assetPath(baseDir, src))): Measurer {
  const loaded = fonts.map((f) => ({ ...f, face: fontkit.create(read(f.src) as Buffer) as fontkit.Font }))
  /** Like CSS font matching: the declared family, the requested style if there is one (else normal), the closest weight. */
  const file = (spec: FontSpec) => {
    const family = spec.family ?? loaded[0]?.family
    const weight = spec.weight ?? 400
    const same = loaded.filter((f) => f.family === family)
    if (!same.length) throw new Error(`font family "${family}" is not in the production's fonts`)
    const styled = same.filter((f) => (f.style ?? 'normal') === (spec.style ?? 'normal'))
    return (styled.length ? styled : same).reduce((a, b) => (Math.abs(b.weight - weight) < Math.abs(a.weight - weight) ? b : a))
  }
  const pick = (spec: FontSpec) => file(spec).face
  return {
    advances(gs, spec) {
      const face = pick(spec)
      const k = spec.size / face.unitsPerEm
      const out = [0]
      // Re-layout each prefix so kerning/ligatures at the boundary match the full run.
      for (let i = 1; i <= gs.length; i++) out.push(face.layout(gs.slice(0, i).join('')).advanceWidth * k + i * (spec.letterSpacing ?? 0)) // CSS: spacing after every character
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
        x += p.xAdvance + (spec.letterSpacing ?? 0) / k
      })
      return d
    },
    fileFamily(spec) {
      const f = file(spec).face as fontkit.Font & { name?: { records?: { preferredFamily?: Record<string, string> } } }
      return f.name?.records?.preferredFamily?.en ?? f.familyName ?? ''
    },
    missing(text, spec) {
      const face = pick(spec)
      return graphemes(text).filter((g) => !/\s/.test(g) && [...g].some((ch) => !face.hasGlyphForCodePoint(ch.codePointAt(0)!)))
    },
    vmetrics(spec) {
      const face = pick(spec)
      const k = spec.size / face.unitsPerEm
      return { ascent: face.ascent * k, descent: -face.descent * k }
    },
  }
}
