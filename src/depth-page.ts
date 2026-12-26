// Browser side of the WebGL depth renderer: resvg-wasm rasterizes each plane (the same rasterizer as export),
// DepthGL composites. Used by depth.html (interactive) and by the headless export (src/depth-export.ts).
import { initWasm, Resvg } from '@resvg/resvg-wasm'
import { DepthGL } from './gl'
import { depthFrame } from './depth'
import type { Compiled } from './model'

let ready: Promise<void> | undefined
export async function createDepthPlayer(canvas: HTMLCanvasElement, c: Compiled, o: { wasm: string; assets: string; supersample?: number }) {
  await (ready ??= initWasm(fetch(o.wasm)))
  const base = new URL(o.assets, location.href)
  const fontBuffers = await Promise.all(c.fonts.map(async (f) => new Uint8Array(await (await fetch(new URL(f.src, base))).arrayBuffer())))
  const images = new Map<string, string>()
  for (const src of c.images ?? []) {
    const b = new Uint8Array(await (await fetch(new URL(src, base))).arrayBuffer())
    let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000))
    images.set(src, `data:image/${src.endsWith('.png') ? 'png' : 'jpeg'};base64,${btoa(bin)}`)
  }
  const gl = new DepthGL(canvas, c.size)
  const raster = (svg: string) => {
    // parsing the fonts costs more than drawing a small plane, so only planes with text get them
    const r = new Resvg(svg, { font: { fontBuffers: svg.includes('<text') ? fontBuffers : [], loadSystemFonts: false, defaultFontFamily: c.fonts[0]?.family } }).render()
    const out = { pixels: r.pixels, width: r.width, height: r.height }
    r.free()
    return out
  }
  return {
    gl,
    /** Play in real time for `ms` from `from`; returns the frame times the browser achieved. */
    async play(from: number, ms: number) {
      const dts: number[] = [], t0 = performance.now(); let prev = t0
      while (performance.now() - t0 < ms) {
        gl.draw(depthFrame(c, from + performance.now() - t0, { href: (s) => images.get(s) ?? s }), raster)
        await new Promise(requestAnimationFrame)
        const now = performance.now(); dts.push(now - prev); prev = now
      }
      return dts
    },
    /** Draw time t; returns how long it took and how many planes had to be rasterized. */
    frame(t: number) {
      const t0 = performance.now()
      gl.draw(depthFrame(c, t, { href: (s) => images.get(s) ?? s, supersample: o.supersample }), raster)
      return { ms: performance.now() - t0, rasterized: gl.rasterized }
    },
  }
}

;(globalThis as Record<string, unknown>).createDepthPlayer = createDepthPlayer
