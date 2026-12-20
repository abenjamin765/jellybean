# ADR 0002: WebGL depth renderer

Status: spike, reversible · branch `webgl-spike` · 2026-12-19

## Decision

Keep SVG as the main renderer. Offer WebGL as an **opt-in cinematic backend** for films that want real depth: layers that separate in space, and a camera that orbits and tilts.

Both renderers read the same `evaluate(compiled, ms)`. The depth vocabulary is small:
- node `z`
- `camera.orbit`

The SVG renderer ignores that vocabulary, so every film still plays flat, unchanged, in the SVG player and export.

## What was built

| Piece | File | What it does |
|---|---|---|
| Vocabulary | `src/model.ts`, `src/author.ts`, `src/compile.ts` | Node `z` (px toward the viewer, animatable with `set(t, 'z', v)`). `camera.orbit({ yaw, pitch, duration, ease })`, or `yaw`/`pitch` on any camera cue. `camera.reset` also levels the orbit. |
| Depth frames | `src/depth.ts` (pure) | Splits one frame into planes: a base plane (z = 0, everything that is not a layer), one plane per layer, and a screen-space HUD (screen nodes and the cursor). Each plane is an SVG pass from `renderSVG` (new `depth` option), so text, shadows and clips come from the same code and the same resvg rasterizer as every other output. Also holds the projection math (`project`, `unproject`). |
| Compositor | `src/gl.ts` (three.js) | Textured planes under a perspective camera (vertical FOV 30°), then the HUD under an orthographic camera. Colour management is off and textures pass through unconverted, so a flat frame matches SVG. |
| Browser / player | `src/depth-page.ts` | Rasterizes each plane with **resvg-wasm**, the same rasterizer as export, and caches the textures by SVG string. Exposes `frame(t)` and `play(from, ms)`. |
| Export | `src/depth-export.ts`, CLI `--mp4 --depth` | Headless Chromium pinned to **SwiftShader** through ANGLE (`--use-angle=swiftshader`). Runs 4 pages in parallel and pipes raw RGBA to ffmpeg. |
| Film | `examples/impossible-depth.ts` | The impossible interface with depth. It reuses the original scene with no script changes to the original. The app explodes into layers (headline 220, command bar 130, footer 95, home 60) as the camera swings to yaw 24° / pitch 16°. It goes flat for the morphs and the drag, then the plan card lifts off the desk (z 180) under a −22° orbit. |

Design points:
- **Zero orbit is exact.** The camera distance is `D = H / (2·zoom·tan(FOV/2))`, so a z = 0 point projects exactly where the flat SVG camera puts it, at any zoom. This is tested.
- **A layer casts a shadow that grows with its z.** It is an SVG `feDropShadow` in the layer pass, so it is WebGL only.
- **The cursor rides the topmost layer under it.** It is projected through the 3D camera at that layer's z, so it stays on what it points at while layers separate.
- **Textures survive camera moves.** Texture scale steps in half-octaves of the zoom, and the base rect snaps to a 256 px grid. The base covers exactly the visible footprint of the z = 0 plane (screen corners cast onto it).

## Evidence

Measured on an M1 Max. Scripts are kept out of the repo; `test/depth.test.ts` keeps the key checks.

**(a) Determinism**

| Check | Result |
|---|---|
| Repeat export: two fresh SwiftShader sessions, 40 frames across the film | **40/40 byte-identical** RGBA |
| Same frame rendered twice in one session | identical (test) |
| Flat film (`impossible.ts`): GL vs SVG export, SSIM | **0.9998–0.9999** at rest; **0.996** mid camera zoom (textures resampled from the nearest half-octave scale) |
| "Player vs export": Metal GPU (what a browser does) vs SwiftShader (export), 5 depth frames, SSIM | **0.99992–0.999998** |

Determinism holds only with a pinned software rasterizer. A GPU result is visually identical but not byte-identical across machines.

**(b) Quality and speed vs SVG**

| | SVG | WebGL depth |
|---|---|---|
| Export, 1280×720 @60 | **11.6 ms/frame** (worker pool, 585 frames) | **205 ms/frame** (4 pages, 793 frames); 456 ms/frame with 1 page |
| Browser playback, M1 Max, headless, 13 s real-time loop | **56.9 fps**, p95 18 ms, 3 frames over 33 ms | **18.5 fps** mean, p95 320 ms, 23 frames over 33 ms |
| Browser playback, software GL | — | 4.9 fps |

Where the depth time goes:
- Compositing a frame whose textures are cached takes **3–4 ms**.
- The rest is re-rasterizing planes whose content changed. That was 2.4 planes per frame on average before the texture cache and fewer after it; 181/781 frames needed no rasterization at all.
- resvg-wasm on the main thread runs at 50–300 ms per plane.
- In export, SwiftShader `readPixels` adds about 80 ms per frame and the base64 hand-off to Node about 120 ms.

Playback is smooth while only the camera moves (cached textures). It stutters whenever content inside a layer animates, because each change re-rasterizes the whole layer texture.

**(c) Text fidelity**
- Flat, text is pixel-equivalent to SVG (same rasterizer; SSIM above).
- Under orbit, text is a texture sampled in perspective: slightly softer, with no hinting at the new angle. 1× textures vs 2× supersampled textures: SSIM **0.9935 / 0.9942** on two orbit frames, at **4× the rasterization cost** (first-frame draw 1.6 s → 6.5 s).
- The contact sheet shows small text stays legible at 24° yaw. Grazing angles (more than about 45°) would need mipmaps or supersampling.

Artifacts:
- `docs/impossible-depth-sheet.png` is the contact sheet.
- `out/impossible-depth.mp4` (1.5 MB, 13.2 s) is not tracked.

## Why opt-in rather than the main renderer

1. **Cost.** Export is about 18× slower, and browser playback stutters on content changes. SVG stays at 57 fps because the browser rasterizes only what changed. The depth renderer rasterizes whole planes.
2. **Determinism needs a browser.** SVG export is pure Node (resvg). Depth export needs headless Chromium + SwiftShader, a heavier dependency for CI and for agents. That is acceptable for a final render, not for every preview.
3. **Most films are flat by design.** UI demos read best face-on. Depth is a moment, such as an exploded view or a card lifting off, not the whole film.
4. **It costs SVG nothing.** Planes are SVG passes, so every SVG improvement (text, images, shadows) carries over automatically.

## If it graduates (next steps, in order)

1. **Rasterize in Node, not wasm.** Use resvg-js in the existing worker pool and hand the GL page pixels only, for an estimated 3–5× export speed-up. For the player, rasterize in a Web Worker (resvg-wasm off the main thread) so changes don't block frames.
2. **Finer planes.** Rasterize animating nodes (morphs, typing) as their own small planes so a change in one widget does not re-rasterize its whole layer.
3. **Mipmaps / anisotropic filtering** for grazing angles, and supersampling only for layers whose angle exceeds about 30°.
4. **Player integration.** `<ui-production renderer="webgl">` falls back to SVG when WebGL is unavailable or reduced motion is set. The poster stays SVG.
5. **Faster export hand-off.** Use a WebCodecs `VideoEncoder` inside the page, or a CDP screencast, to drop the 120 ms base64 hop. GPU export for previews; SwiftShader for final masters.

## Departures from the brief

- **three.js, not regl.** It has camera and texture plumbing out of the box. The compositor is about 80 lines and could be ported.
- **resvg-wasm rasterizes in the browser rather than the page's own SVG rendering.** This makes player and export match (SSIM 0.9999). Chromium's SVG rasterizer differs from resvg by about 0.996 (ADR 0001).
- **`impossible-depth.ts` is a separate cut** that imports the original scene. `impossible.ts` changed only to export its nodes; its film is unchanged.
