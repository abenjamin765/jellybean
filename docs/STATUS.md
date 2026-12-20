# Status

_Last updated 2026-12-19 · branch `export-pipeline` (off `morph` ← `state-layout` ← `phase0-phase1`)_

## Runnable now

```bash
pnpm install
pnpm test                                   # 89 tests: timeline, determinism, choreography, validation, state layout, morphs, export, player, params/directions/schema, representative changes
pnpm export examples/search.ts --mp4 --png 4200 --inspect 4200
pnpm export examples/order.ts --mp4 --inspect 3300     # order card states → out/order/video.mp4
pnpm export examples/follow.ts --webp --gif --width 640 --png 9000 --svg 9000   # animated WebP/GIF + static frames
pnpm export examples/follow.ts --mp4                   # H03 "Follow the object" → out/follow/video.mp4 (~30 s on 9 workers; --workers n, 1 = serial)
                                            # → out/search/{production.json, poster.png, frame-4200.png, video.mp4} + JSON report
pnpm export examples/follow.ts --params examples/brands/fernhill.json --direction tutorial --mp4   # hero 05: re-branded, re-themed, tutorial pacing
pnpm export out/follow/source.json --params '{"accent":"#e5484d"}' --png 5000   # the portable JSON form, schema-checked
pnpm export examples/follow.ts --png 5000 --width 1920 # same-aspect output size change (PNG/MP4/WebP/GIF)
pnpm export examples/assemble.ts --mp4                 # hero 01: the interface assembles itself
pnpm export examples/impossible.ts --mp4               # hero 04: the impossible interface
pnpm export examples/impossible-depth.ts --mp4 --depth # WebGL depth cut (spike, ADR 0002): layers + orbiting camera, ~3 min
pnpm export examples/impossible.ts --mp4 --fps 30 --out out/hero06 && \
  pnpm export examples/impossible.ts --webp --gif --fps 25 --width 640 --publish --title "The impossible interface" --out out/hero06
                                            # hero 06: out/hero06/index.html embeds the player and links MP4/WebP/GIF/PNG (serve the folder statically)
pnpm rehearse                               # Phase 6 inspector on out/follow (export it first); any production: /inspector.html?src=/out/<name>/production.json
pnpm export examples/follow.ts --sheet cues # contact sheet: one labelled frame per cue end (or --sheet 12 for evenly spaced)
pnpm schema                                 # regenerate schema/*.schema.json from src/model.ts
pnpm dev                                    # player at http://localhost:5173/player.html (run the export first)
pnpm experiments                            # Phase 0 rendering spike → experiments/out/results.json
node baseline/stageshow/film.mjs            # Stageshow baseline → out/baseline-stageshow/baseline.mp4
pnpm typecheck
```

Requires Node ≥ 20, ffmpeg/ffprobe on PATH, and Playwright's Chromium (pinned `playwright@1.64.0` → chromium-1248).

## Completed

<<<<<<< HEAD
- **Embed anywhere (branch `embed`).** Tests: `test/transparent.test.ts`, `test/loop.test.ts`, `test/embed.test.ts` (Chromium). Demos: `examples/embed/`.
  - Transparent output: `background: 'none'`; `--webm` (VP9 alpha) and `--mov` (ProRes 4444). Alpha checked by decoding each format.
  - Seamless loops: `loop: true` and the `landing` direction; values ease back to frame 0, exports drop the repeated frame, `loop-seam` warns.
  - Scroll-driven playback: `scroll` / `scroll="#el"` / `scrollRange`; reduced motion keeps the poster.
  - Live parameters: `player.set()` and `data-param-*`, compiled in the page by a lazily loaded compiler.js (180 KB gz). First call 220 ms, then ~10 ms per change. player.js 5.1 → 6.0 KB gz.
  - `--publish` shows all of it.
- **Clio prop library (branch `product-capture`, local only).**
  - Clio ran from Aaron's checkout on :8797 with `CLIO_DB=memory`: in-memory database, stand-in signing, no mail, no source or git changes. I stopped the server afterwards.
  - A fictional studio was seeded through Clio's own API: 5 shoots, 4 issued agreements, 3 issued invoices, a client portal with a portrait plan of 8 people, and a gallery of generated images.
  - 28 named components were captured from 13 screens (both the workspace and the client portal) into `products/clio/lib` (gitignored): 90 actions and 71 measured states.
  - Fidelity: SSIM of each prop over its backdrop plate is 0.68–0.95, median about 0.84. Lucent's stack falls back to Inter. With SF Pro left as rendered (substituted by Inter), the median is about 0.78.
  - Engine additions: `#rrggbbaa` colours, `font.letterSpacing`, capture `--state`/`css`, backdrop plates, SVG assets, pseudo-element hairlines, inset rings, sr-only text, balanced wrapping.
  - Known gaps: glass `backdrop-filter` blur, gradient border rings on panels, dashed borders, and custom radio controls (style picker 0.70). Portrait/mobile layouts aren't captured (desktop only).
  - **Round 2 (after the Director's first Clio film):**
    - Fixed the resvg panic for an off-canvas cursor (test first).
    - Timed a second film (`docs/assessment.md`).
    - Capture: auto sizes, sub-pixel boxes, flex-grow, row hover/pressed, current-item states, page backdrops, page-title props, after-states by driving Clio (approve, sign, pay).
    - Library: 39 props (28 → 39, 11 new). Median fidelity on the 28 shared props 0.846 → 0.868. Overflow warnings 66 → 15.
    - The second film re-made with no hand patches: `products/clio/films/plan-v2.ts`.
  - **Round 3 (the Director's film on 317adf0):**
    - Keyed list morph in the engine (`key` on nodes; insert/remove/reorder); the generator emits row keys.
    - Overview page header prop.
    - Shrink-to-fit widths measured in the browser.
    - Library overflows 15 → 12.
    - The Director's film on the new library: 41 → 5 overflow warnings. The 5 left are one cause: the Overview page is 842 px tall in Clio too (it scrolls), more than the scene's fixed 800 px page column.
- **Product capture (branch `product-capture`).** `pnpm capture` + `pnpm generate`: page → spec (tokens, fonts, component trees with named parts, forced hover/focus/pressed states, actions) → editable props + agent manifest.
  - Fidelity of generated props against element screenshots (fixture page set in Inter): card 0.989, list 0.985, detail 0.969, nav 0.962 (avatar placeholder). The same page in the system font: 0.82–0.90 (font substitution).
  - URLs are fetched only when robots.txt allows; saved pages load offline.
=======
- **WebGL depth spike (branch `webgl-spike`, ADR 0002).** Opt-in renderer over the same `evaluate()`.
  - Vocabulary: node `z`, `camera.orbit({ yaw, pitch })`. SVG ignores both (tested).
  - Planes are `renderSVG` passes, rasterized by resvg (wasm in the browser), composited by three.js. Export runs in headless Chromium + SwiftShader.
  - Evidence: repeat export 40/40 byte-identical; flat GL vs SVG SSIM 0.9998 (0.996 mid-zoom); Metal vs SwiftShader 0.9999.
  - Cost: export 205 vs 11.6 ms/frame (SVG); playback 18.5 vs 57 fps on M1 Max (stutters when layer content changes).
  - Output: `examples/impossible-depth.ts`, `docs/impossible-depth-sheet.png`. Recommendation: opt-in cinematic backend, not the main renderer.
>>>>>>> webgl-spike

**Phase 0**
- Read the brief; studied Stageshow at source level (kit `act.ts`, `clock.ts`, `measure.ts`, `Camera.tsx`) plus Remotion, Motion Canvas, Theatre.js, GSAP, Lottie, Rive, R3F → `docs/adr/0001-architecture.md`.
- Rendering spike (resvg vs Chromium SVG vs Canvas2D vs DOM) with recorded evidence → ADR table, `experiments/out/`.
- Baseline production authored with Stageshow, filmed deterministically to MP4 → `docs/baseline.md`.

**Phase 1 vertical slice** (prop definition → stage → semantic choreography → compiled timeline → render → player → export)
- `src/model.ts` JSON data model (Source, Compiled, Track/Segment, Cue, Diagnostic).
- `src/layout.ts` stack/absolute layout with fontkit text metrics; stable path ids; anonymous wrappers transparent to addressing; overflow diagnostics.
- `src/compile.ts` semantic cues → explicit tracks: `reveal` (node / word-by-word kinetic text), `hide`, `cursor.move`, `cursor.click`, `type`, `state`, `set`, `camera.fit`, `camera.reset`, `sequence/parallel/stagger/wait`; conflict detection; seeded jitter; missing/ambiguous target errors with cue paths.
- `src/timeline.ts` pure `evaluate(compiled, ms)` (binary search per track, CSS-exact cubic-bezier).
- `src/render-svg.ts` pure frame → SVG (shadows, clips, rounded rects, text, paths, camera, constant-size cursor).
- `src/player.ts` `<ui-production>` custom element: fetch or set production, play/pause/seek/loop, scrubber, keyboard (Space/K, ←/→ ±1 s, Shift ±100 ms, Home/End), reduced-motion poster, font loading, rAF cleanup on disconnect.
- `src/export.ts` + `src/cli.ts` resvg → PNG; raw RGBA → ffmpeg H.264 yuv420p MP4; poster; `--inspect` JSON (active cues, camera, cursor, named bounds).
- `src/props.ts` first props: `Headline`, `SearchBar` (parts field/query/caret/placeholder, state focused), `Results` (rows, state picked).

**State-driven layout** (branch `state-layout`, ADR addendum)
- States override size, position, stack settings and `hidden` as well as paint; each state change relayouts and
  the compiler emits interpolated box tracks (`bx/by/bw/bh`) plus `vis` fades. Ids are stable across states.
- Targets and `camera.fit` resolve against the layout in effect at the cue's time; `--inspect` bounds are the
  boxes in effect at t.
- `OrderCard` prop (summary → detail → fulfilled confirmation) and `examples/order.ts`.

**Masked collapse + shared-element morphs** (branch `morph`, ADR addendum 2)
- Clipping containers act as the mask during relayouts; content never fades while the box is larger than it.
- `morph(a, b)` and `cursor.drag(a, b, { carry: true })`: one object becomes a different node elsewhere in the
  tree (even on another device frame), with a flight layer above the scene.
- Props: `AppWindow`, `Phone`, `ShipRow`, `Notice`; `OrderCard` widths configurable; rows share leftover
  space among multiple `fill` children.
- `examples/follow.ts`: order card → detail → fulfilled → dragged into the Shipped list (becomes a row; the
  list makes room) → flies to the phone (becomes a notification) while the camera follows it.

**Parallel export** (branch `export-pipeline`)
- `eachFrame()` renders SVG on the main thread (~0.3 ms) and rasterizes in a `worker_threads` pool
  (default `availableParallelism() − 1`), delivering RGBA strictly in frame order with a bounded window
  (3 × workers). Used by MP4 export; `--workers n` on the CLI.
- Shadow filter region is now in user space, sized to the blur reach (1.5 × blur) instead of ±50 % of the box.

**Phase 5 export formats** (branch `export-pipeline`)
- `--webp` / `--gif` (`renderAnimation`): looping animated WebP (lossless by default) and GIF via `sharp`
  (prebuilt libvips with libwebp, cgif and libimagequant; free npm dev dependency, no system install). Same
  parallel rasterizer; `--width` scales by re-rendering the vector frame, not by resampling pixels.
- Frame delays are computed on the format's clock (1 ms WebP, 10 ms GIF) from the running total, so a 30 fps GIF
  alternates 30/40 ms and never drifts. GIF defaults to 25 fps and refuses > 50 fps (browsers clamp it).
- `--svg ms,…` (`renderStandaloneSVG`): self-contained SVG frames with text outlined from the production's own fonts
  (same fontkit shaping as layout), so they render identically with no fonts installed. `--png` unchanged.

**Phase 4 portable production** (branch `export-pipeline`)
- Exposed parameters: `{{name}}` anywhere in a Source, declared in `source.params` (string/number/color, default,
  range), bound before layout (`src/params.ts`). A string that is exactly one placeholder takes the value's type.
- Theme tokens: every prop colour is a `theme.*` token (`src/theme.ts`), declared by `production()` as a colour
  parameter with the default theme, so any production re-themes from JSON. Default output is pixel-identical.
- Direction presets (R11, `src/direction.ts`): `commercial`, `tutorial`. Tempo (uniform time scale), motion
  ease, reveal defaults, holds after actions, camera zoom. Presets only fill what a cue leaves unset; tempo and
  holds apply everywhere; override by spreading a preset. Compiled output records the direction and is explicit.
- JSON Schema generated from `src/model.ts` (`schema/`), Ajv validation of JSON input in the CLI
  (`src/validate.ts`); patterns for colours, ids, path data and font paths (relative, no URL, no `..`). The
  renderer escapes every interpolated attribute value, so the player is safe even with unvalidated JSON.
- CLI: `--params file|json`, `--direction`, writes `source.json`; unknown arguments are rejected (exit 2).
- **Hero 05** (brief-4 numbering; brief H04 REUSE + R11): `examples/follow.ts` with all copy parameterised and
  `examples/brands/fernhill.json` (new brand, euro prices, longer copy, dark theme), each performed with both
  presets → `docs/hero05-contact-sheet.png` (rows: default/commercial, fernhill/commercial, default/tutorial,
  fernhill/tutorial; columns: the same six cue ends).

**Engine gaps for the director thread** (branch `export-pipeline`)
- Overlapping morphs into one container: layout moves can be taken over mid-flight (the later move starts from
  the earlier one's value at that instant); a morph whose destination moves mid-flight is re-aimed and still
  lands on it. Other overlaps remain `conflict` errors.
- `cursor.hide()` / `cursor.show()` (fade, default 250 ms); `hidden-cursor` warning on click/drag while hidden.
- `camera.fit([a, b, …])`: frames the union of the targets; keeps framing them through relayouts and morphs until
  the next camera cue (hidden targets drop out). `examples/order.ts` now re-centres on the collapsing card.

**Hero moments 01, 04, 06** (brief-4 numbering; branch `export-pipeline`)
- Engine fix first: a camera cue starting at the same instant as a relayout hands off from the previous fit's
  tracking instead of conflicting (also when it ends before the relayout).
- **01 "The interface assembles itself"** (`examples/assemble.ts`, ≈ brief H02 REVEAL): six raw blocks fly from a
  parts tray into an empty app window at once and become a sidebar, header, three metrics and a chart; the tray
  collapses, the window recentres under the following camera; bars grow, numbers type in. New props: `Block`,
  `StatCard`, `BarChart` (state `filled`), `SideNav`.
- **04 "The impossible interface"** (`examples/impossible.ts`): a headline word drops into the app's command field,
  the Upgrade button grows into the pricing page, the Pro plan is pulled out through the window's clipped edge
  and lands on the desktop as a widget, with the camera framing window and widget together.
- **06 "One source, published everywhere"** (≈ brief H06 PUBLISH): `--publish` writes a static folder with the
  embed page (`<ui-production>`), a 9 KB bundled player, the fonts, and download links for every format exported
  from the same source.

**Phase 6: rehearsal inspector** (branch `rehearsal`, off `export-pipeline`). Read-only, not an editor.
- `inspector.html` + `src/inspector.ts`: the real `<ui-production>` player (preview + scrubber) with an SVG
  overlay; a timeline with every cue as a marker (overlapping cues stack in lanes; click/Enter seeks to the
  cue's start; active cues highlight); toggleable overlays for prop bounds, named anchors, and the camera frame
  (shown in a camera-free "world view" so you see what the camera is looking at); hover/click selects a node
  (box, opacity, states); active cues at t; the diagnostics list. Load by `?src=` or by picking a file.
- The player now fires `timeupdate` (public API, also useful for host pages).
- `--sheet cues|N`: a contact sheet PNG, one cell per distinct cue end (where each beat has landed) or N
  evenly spaced moments, labelled with time and cue.

**Phase 7: reference productions** (branch `rehearsal`)
- `examples/ref-commercial.ts`: cinematic commercial ("Lumen"): dark, no cursor, title/end cards in screen
  space, smash cut into a push-in, camera cuts between details, commercial direction. 9.4 s.
- `examples/ref-walkthrough.ts`: instructional walkthrough ("Invite a teammate"): light, tutorial direction,
  cursor-led, highlight rings, a screen-space step list, one camera move framed beside it. 30.1 s.
- `examples/ref-casestudy.ts`: design-system case study ("Grove"): an editorial board wider than the frame,
  lateral pans, chapter captions, a specimen morphing into the product, ends on the whole board; custom
  `editorial` direction. 17.4 s.
- Missing abstractions found and fixed: layout `justify`; `screen` layers; `camera.fit({ area })`;
  `highlight()` + animatable `strokeWidth`; `Button`; `SideNav` selection states; off-canvas culling (resvg
  panics on wholly off-canvas filters/clips). Found and left open: see docs/assessment.md.

**Phase 8: docs.** README, docs/getting-started.md (its example is `examples/hello.ts`, compiled by a test),
docs/api.md, docs/production-format.md, docs/assessment.md (what it simplifies / what remains hard, with the
measurements).

**Design-tool cursor + touch** (branch `design-tool`)
- `cursor.draw(t)` drags a box out from its top-left (box corner locked to the cursor); `cursor.round(t, r)` pulls the
  corner-radius handle (cursor sampled onto the handle); `selection(id, of, {handles, size, radius})` is chrome that
  follows its target every frame: outline, corner handles, live "W × H" label, radius handle; on text it hugs the
  characters typed so far. Generic look, no product branding.
- `cursor.shape('arrow' | 'cross' | 'text' | 'touch')`: crosshair, I-beam, and a fingertip indicator for phone films.
  `cursor.click(t, { hold })` is a long-press; `{ pulse }` sends a ring out from the press (on by default for touch).
- `examples/design.ts` (rectangle → radius → text), `examples/touch.ts` (portrait tap + long-press); `test/design.test.ts`.
- Not yet: pinch (two fingers), swipe/scroll without a carried object, sketch → wireframe → mockup.

## Verified capabilities (evidence)

- **Images** (`test/images.test.ts`, fixtures generated with sharp): cover crops to the centre, contain letterboxes, fill stretches, radius rounds, `Avatar` is a circle (pixel checks on the resvg export); the browser player, served from a `publish` folder, matches the export at SSIM 0.9994; standalone SVG frames embed data URIs; URLs, absolute paths, `..`, data URIs, SVG and WebP sources are rejected; a missing file warns.

- **Text score** (`test/score.test.ts`, `examples/score.ts`): a recruiter message typed with rest/rush/stress/hold differs from the plain run exactly where marked (+650 ms before "Your", ≈0.5× through the burst, 1.6× on "quick", +900 ms before the send click) and is identical elsewhere; no score or `[]` compiles to identical tracks. Direction presets supply amounts; punctuation prosody pauses after "applying!" (full) and "Maya," (half). A scored headline reveal: rest/hold gaps, rush halves the stagger, a reveal group shares a start, stress overshoots to 1.08 and settles, soften settles at 0.72; the poster shows the whole headline as plain words. Unknown words/cues and backwards ranges are errors; `soften`/`enter` in typing warn.
- **camera.fit on a target about to be revealed** (`test/camera-reveal.test.ts`): no `hidden-target` warning when the reveal is with, during or right after the move; the camera ends on the revealed box even when the reveal shifts it; still warns for targets that stay hidden.

- **Multi-line text** (`test/text.test.ts`): `breakLines` gives the same line starts as Chromium (`white-space: pre-line`, Inter via @font-face) in 72/72 cases (6 texts × 4 widths × 3 size/weights, with dashes, long words, `\n`, blank lines). Narrowing our width by 6 px breaks 26 of them, so the test is sensitive. Clamp with ellipsis, centred lines, and typing into a wrapping composer (container and the node below grow by exactly the added lines; no height jump over 5 px between 10 ms samples; the rendered line count equals breaking each typed prefix).
- **Custom fonts** (`test/fonts.test.ts`, macOS Georgia declared as "Brand Serif" with regular, italic and bold faces; skipped where Georgia is absent): the export frame matches the browser player at SSIM 0.990; without the export's family renaming resvg substitutes another face (0.832). A state switching weight 400 → 700 steps at the middle of the transition and widens the box.

| Claim | Evidence |
|---|---|
| Direct seek = forward playback = reverse playback = JSON round-trip, every frame | `test/core.test.ts` "determinism" — 571 frames hashed four ways |
| Same source compiles byte-identically | test "compiling twice…" |
| Parallel export = serial export, byte for byte | `test/export.test.ts` "parallel export…": per-frame RGBA hashes across follow.ts (1 vs 4 workers) and MP4 sha (1 vs 6). Full follow.ts MP4 sha identical at 1, 4 and 9 workers (`22c48b52f636…`). A mutated pool (reversed pixels) fails the test. |
| follow.ts export (783 frames, 1280×720) | before: 237 ms/frame, 186 s serial. Tighter shadow region: 178 ms/frame, 139 s serial. 9 workers: 28–33 s (≈4.5× over the new serial, ≈6× over before). Runs are noisy on a shared machine (4 workers 36 s, 8 workers 41 s in one run). |
| Animated WebP/GIF: size, frames, timing, loop | `test/export.test.ts`: libvips read-back of width, page height, loop 0, delay sum = reported duration (within one tick of frames × 1/fps); last page equals the directly rasterized final frame (WebP error < 0.01/255, GIF < 3/255). follow.ts at 640 px: WebP 783 frames @60 fps → 3.1 MB, 14 s; GIF 326 frames @25 fps → 2.5 MB, 12 s; both 13.04–13.05 s long. Identical consecutive frames are merged by the encoders (585 / 252 stored frames). Mid-animation frames decoded in Chromium (WebCodecs ImageDecoder) look clean. |
| Lossy animated WebP is not good enough for UI | q90 lossy streaks flat areas (mean error 2.36/255, worst 5.25, visible in Chromium); near-lossless 0.34; lossless 0 at +30 % bytes → lossless is the default |
| Standalone SVG frames | test: no `<text>` left; rendered with no fonts it matches the font-backed PNG (mean error < 0.05/255); follow frames SSIM 0.99998 |
| Parameters, theme, presets | `test/portable.test.ts`: typed binding and errors (unknown, wrong type, out of range, undeclared); re-theme keeps every box and cue; commercial/tutorial keep the cue list (duration 10.6 s vs 19.6 s on follow); tempo 2 doubles every cue time (±1 ms); presets don't override explicit cue values; holds add exactly hold × tempo |
| Schema & safety | schemas match a fresh generation; follow Source and Compiled validate; rejected: `../` and URL font paths, script in a colour, unknown props, unknown actions, script in path data; renderer escapes a malicious background |
| Hero 05 | all four brand × direction combinations compile with zero diagnostics and identical cue lists (`test/portable.test.ts`); contact sheet `docs/hero05-contact-sheet.png` |
| Overlapping morphs | `test/gaps.test.ts`: no conflicts; final boxes equal the static layout; each flight lands on its destination although it moved mid-flight; no box track moves more than 4 px in 1 ms. Reverting either fix fails a test. |
| Cursor visibility, multi-target camera | `test/gaps.test.ts`: opacity 0 → fade → 1 → 0, cursor absent from SVG while hidden; union framing; re-framing after a layout change; reset stops following; overlapping camera cues still conflict |
| Hero 01 / 04 | `test/heroes.test.ts`: zero diagnostics; six morphs in flight together; end states (parts shown, blocks gone, window centred, values typed, bars grown; word, button, card each became their destination; the widget lands outside the window and was lifted above the clip in flight) |
| Hero 06: player = PNG = MP4 = WebP = GIF at the same instant | `test/publish.test.ts`: published folder self-contained; Chromium loads `index.html`, seeks to 6200 ms; SSIM vs the PNG: player 0.9945, MP4 0.9942, WebP 1.0, GIF 0.9995; a frame 400 ms later scores lower (the check can fail). Also opened in the in-app browser: the page plays, seeks and lists all four downloads. |
| Phase 6 inspector | `test/rehearsal.test.ts`: lane packing never overlaps; named-node listing excludes word splits/wrappers; world view has no camera tracks; in Chromium: one marker per cue, clicking a morph marker seeks to its start and lists it as active, bounds/anchors toggle, the camera frame appears in world view, clicking a node's box on the stage selects it, zero page errors. Also driven by hand in the in-app browser on follow.ts. |
| Contact sheet | same file: one cell per distinct cue end; grid width; evenly spaced mode spans 0…duration |
| Reference productions | `test/references.test.ts`: each compiles with zero diagnostics under its direction; motion language asserted (commercial: cursor never visible, zoom > 2, a cut, two screen layers; walkthrough: the five clicks in order, each ringed at click time, every step ticked, the form framed left of the guide during typing; case study: > 2000 px lateral travel, zoom ≤ 1.3, ends < 0.5, no cursor, specimen lands in the product). `justify`, `screen`, `area` and off-canvas culling each have a test that fails without the change. |
| Camera hand-off | `test/gaps.test.ts`: fit + relayout at the same instant, both orders and a fit shorter than the relayout: no diagnostics, lands on the new target, no jump, deterministic; failed before the fix |
| Shadow region change is invisible | frames 5000/7500/9500 identical to before; frame 3000 SSIM 0.99998 (PSNR 73 dB) |
| H01 click aims at a named part after it moves/resizes | test "H01…" (two layouts, cursor lands on each field center) |
| H05 inspect any moment | `pnpm export … --inspect 4200` prints active cues, camera, cursor, bounds |
| H06 player frame = exported frame | test "H06…": Chromium player at 4200 ms vs resvg PNG, **SSIM 0.9966** |
| H04 (partial) overflow detected, not clipped | test "H04…" |
| Missing target / conflicting writes fail validation with paths | tests under "validation" |
| Compiler/evaluator/renderer are DOM-free; player imports only evaluator+renderer | tests under "layering" |
| MP4 is H.264 yuv420p with exact frame count | test "encodes an H.264…" (ffprobe `-count_frames`) |
| Export throughput | 1280×720 @60 fps: 571 frames in 31.5 s (**55 ms/frame**), single thread |
| State transition interpolates continuously (380→520 px wide, title moves <12 px per 60 fps frame) | `test/state-layout.test.ts` |
| Seek = forward = reverse = JSON round-trip through both relayouts (497 frames) | `test/state-layout.test.ts` |
| Cursor clicks the button at its *expanded* position; camera frames the *expanded* card | `test/state-layout.test.ts` |
| Hidden parts take no space, fade in/out, badge resizes to its swapped label | `test/state-layout.test.ts` |
| Order story export | 497 frames @60 fps 720p, 40 ms/frame → `out/order/video.mp4` |
| Card never larger than its visible content during expand/collapse | `test/morph.test.ts`: worst 0.00 px (old timings: 89.2 px, test fails) |
| Seek = forward = reverse = reload = shuffled seek across morphs (783 frames) | `test/morph.test.ts` |
| Morph surface continuous; lands exactly on the row's box; clean handover | `test/morph.test.ts` |
| Cursor stays on the carried object every frame of the drag (<0.5 px) | `test/morph.test.ts` |
| Object stays inside the camera frame while flying to the phone; camera lands on the phone | `test/morph.test.ts` |
| Follow export | 783 frames @60 fps 720p, **237 ms/frame** (large blurred window/phone shadows dominate) |
| Compiled production size | `out/search/production.json` 12.3 KB |

## Baseline vs slice (same story)

| | Stageshow baseline | Our slice |
|---|---|---|
| Story code | 52 TSX + 12 CSS = 64 lines | **28 lines** (`examples/search.ts`) |
| Prop/UI code written for it | included above (panel, rows in TSX/CSS) | 50 lines (`src/props.ts`, reusable library) |
| Harness to get an MP4 | 40 lines (vite/main/index + film.mjs) | 0 (CLI) |
| Timing visible in script | no (CSS + component defaults) | yes; every cue's t0/t1 in `production.json` |
| Seek to t | replay 0..t in a browser | `evaluate(c, t)` |
| Export path | Chromium, 85 ms/frame @30 fps 720p | resvg, 55 ms/frame @720p, no browser |

Honest reading: story code is 56 % smaller; counting the props we had to write for this story, total is ~equal
(78 vs 64). The 50 % target is met only once props are reused across productions — not yet demonstrated.

## Representative changes (H04), `test/changes.test.ts`

| Change | Automatic? | What happens |
|---|---|---|
| Longer headline | Yes | Re-measured with the bundled font, re-laid-out, everything re-aimed; a headline wider than the stage → `overflow` warning |
| Resized / moved target | Yes | The cursor lands on the new centre (tested at two positions and widths) |
| Replaced collection contents | Yes, within limits | Rows and container re-lay-out; cues on rows that still exist resolve; a cue on a row that no longer exists → `missing-target` error |
| Theme change | Yes | Paint only: identical boxes, cue list and timing |
| Output size, same aspect | Yes | `--width` re-renders the vector frames (PNG, MP4, WebP, GIF); verified 320×180 → 640×360 PNG and MP4 |
| Output size, new aspect | Yes, by layout variant | `layouts.portrait` (size + node changes by address), same script; the walkthrough compiles cleanly at 1080×1920 with the same cues and the camera re-aimed (`test/layouts.test.ts`). Without a variant, the stage still re-lays-out at native size and reports `overflow` |

## Risks / known gaps

- H03 met for the reference production: card → detail → confirmation → list row → phone notification. Not yet:
  text-size interpolation; height-aware content matching in morphs (content scale follows width only); shadow
  interpolation (shadows crossfade); morphing to a destination that is itself mid-transition.
- Shadows are still ~85 % of raster time. Layered-rect approximations (8–24 layers) measured only 0–20 % faster
  than resvg's blur at SSIM 0.995–0.9985, so not adopted. Parallel workers are the lever; MP4 encode (x264
  medium) shares the same cores.
- A state change placed in a later `parallel` branch but earlier in time gives a `layout-order` warning rather
  than re-resolving earlier targets.
- The player does not run the schema (it would add Ajv to the bundle); it relies on renderer escaping. Validate
  packages with the CLI before publishing. No size caps on packages yet.
- New-aspect output needs a layout variant per aspect (`layouts`); there is no automatic responsive reflow, and text size can't change mid-film.
- Brand durations differ slightly (cursor travel depends on where things are): 10.63 s vs 10.69 s commercial.
- Theme tokens cover the prop library; literal content tints (`#cfe3ff` thumbnails) are content, not theme.
- Images are PNG/JPEG only (resvg can't decode WebP) and need an explicit size. No z-order control beyond tree order.
- Cursor targets the layout box at rest; a target mid-animation (e.g. sliding in) is aimed at its final place.
- Camera zoom interpolates linearly in scale (fine ≤2×; use log-space for big zooms); no edge clamping.
- 60 fps playback not yet measured on a documented machine (the in-app browser pane throttled rAF to 30 Hz). `evaluate+renderSVG+innerHTML` ≈ 0.1 ms per call measured in-page, excluding paint.
- WebP/GIF hold every frame in memory (refuses > 2 GB; use `--width`/`--fps`). GIF palettes are per frame, so long
  gradients may dither. Standalone SVG frames are bigger than the player's (outlined text, ~75 KB at 720p).
- Text: no fallback chain (a `missing-glyph` warning instead), no hyphenation or break-anywhere, no bidi/CJK testing. Font weight changes are steps (static files). Wrapped text breaks lines with the base weight's advances, so a state that changes weight on wrapped text may break slightly differently from Chrome.
- Player redraws via `innerHTML` each frame (fine at ~40 nodes; patch attributes if scenes grow).

- WebGL depth (spike): playback stutters when content inside a layer animates (whole-layer re-rasterize in
  resvg-wasm on the main thread); export needs Chromium + SwiftShader for byte-identical output; text under steep
  orbit (> ~45°) softens without mipmaps. See ADR 0002 for the graduation path.

## Next steps

1. PowerPoint / Google Slides / Keynote smoke tests of the MP4 in the real apps (needs a person); Google Docs poster link.
2. Reverse-seek property tests over random productions; package size caps.
3. Explicit z-order; height-aware morph content.
4. More props (button, toast, list, card); a `loop` direction preset.
5. Contact sheet CLI.
6. Two more reference productions (commercial, looping) to test reuse and the 50 % claim.
