# ADR 0001 — Architecture: compiled timeline, native SVG scene, resvg export

Status: accepted for Phase 1 (reversible) · 2026-12-19

## Context

The brief asks for a renderer-independent, serializable prop + timeline model with random-access
evaluation (`evaluate(compiled, ms)`), a web player, and deterministic frame export. Stageshow is the
named reference. Before committing we needed evidence on: text fidelity, clipping/shadows/rounded
geometry, measurability of named elements, seek determinism, offline rendering throughput and encoding.

## Prior art (what to adopt / avoid)

| System | How it works | Adopt | Avoid |
|---|---|---|---|
| **Stageshow** (read source: `benjitaylor/skills/stageshow/kit`, MIT) | React DOM + CSS transitions; imperative `async script(a: Act)` mutates scene state (`a.set`, `a.click('name')`, `a.type`); targets are `data-target` elements measured with `getBoundingClientRect`; camera is a CSS transform transition; determinism via a virtual clock that monkey-patches `setTimeout`/rAF/`Date` and freezes WAAPI/CSS animations, stepped by a recorder. | Named targets instead of coordinates; semantic verbs (click/type/move/stagger); named easing curves taken from film practice (`house`, `settle`, `trip`); cursor arcs timed by distance; poster for reduced motion; "authored illustration, not automation" framing. | Time living in three places (script awaits, CSS durations, component defaults) — script time ≠ visible time; no seek (frame N requires stepping 0..N−1); a browser is required to render or measure anything; patching globals breaks tooling (we hit it: Playwright's `waitForFunction` hangs under the virtual clock). |
| **Remotion** | React components as a pure function of `frame`; renders by screenshotting Chromium per frame, encodes with FFmpeg. | `f(frame) → picture` purity; parallel frame rendering; explicit fps/duration. | Browser-in-the-loop export (heavy, ~100–300 ms/frame); no semantic layer — authors still compute motion per frame. |
| **Motion Canvas** | Generator-based imperative scenes over a Canvas2D scene graph; seeking is done by re-running generators from 0 with caching. | Typed scene graph with signals; `yield* all()/sequence()` composition vocabulary; editor with scrubbing. | Seek = replay (cost grows with t); Canvas means no inspectable DOM/vector output. |
| **Theatre.js** | Keyframed property tracks per object, JSON state, studio UI for scrubbing. | Tracks keyed by (object, prop), JSON serialization, random-access sampling. | Keyframes as the authoring surface (too low-level for agents). |
| **GSAP** | Imperative tweens on a timeline; `timeline.seek()` is random access but needs live targets. | `sequence/parallel/stagger` vocabulary, position parameter, label semantics. | Mutating live DOM; not serializable; license terms. |
| **Lottie** | After Effects export → JSON layers + keyframes, played by a runtime (SVG/Canvas). | Data-only portable package played by a small runtime — exactly our R06 shape. | Authoring only through AE; no semantics, no layout, no measured targets. |
| **Rive** | State machines + binary runtime format, own renderer. | Prop states/actions as first-class; runtime-independent file. | Proprietary editor-first authoring; interactivity before determinism. |
| **R3F** | Declarative React reconciler for three.js with a render loop. | Declarative tree as a pure description. | Frame-loop mutation (`useFrame`) — non-deterministic by default. |

Conclusion: the gap the brief describes is real. Nobody combines **semantic, target-addressed authoring**
(Stageshow) with **a compiled, random-access, data-only timeline** (Lottie/Theatre) and **browser-free export**.

## Experiments (`pnpm experiments` → `experiments/out/results.json`)

One test scene (rounded card, drop shadow, gradient, clip-path, three Inter text runs incl. ligatures,
em dash, curly quotes and diacritics, a cursor path, a camera scale) rendered four ways at 960×540:

| Measure | Result |
|---|---|
| resvg (offline, Rust via `@resvg/resvg-js`, bundled Inter TTF, system fonts off) vs Chromium SVG — SSIM | **0.9959** |
| Chromium Canvas2D (hand-drawn equivalent) vs Chromium SVG — SSIM | 0.9923 |
| Chromium HTML/CSS DOM vs Chromium SVG — SSIM | 0.9772 (box-shadow ≠ feDropShadow, line-box placement) |
| Text width: fontkit (pure JS, no browser) vs Chromium `getComputedTextLength` | Δ ≤ **0.01 px** on all three runs |
| Render same frame twice — resvg / Chromium SVG | identical SHA-256 / identical SHA-256 |
| Frame 37 rendered directly vs after rendering frames 0–36 (resvg) | identical hash |
| resvg throughput (incl. PNG encode) | 118 ms/frame @960×540, 273 ms/frame @1080p (shadow filter dominates) |
| Chromium screenshot throughput | 320 ms/frame @960×540 (setContent + screenshot) |
| 60 frames → ffmpeg H.264 yuv420p | 0.5 s encode, ffprobe confirms 60 frames h264/yuv420p; GIF via palettegen OK |
| Animated WebP via local ffmpeg | **not available** (`libwebp_anim` missing in Homebrew build) — R10 needs another encoder (e.g. `img2webp`/sharp) |

Visual check: `experiments/out/grid.png` (A resvg · B Chromium SVG / C Canvas · D DOM). Difference map:
`experiments/out/diff-resvg-vs-chromium.png` — residuals are antialiasing on glyph edges and blur tails.

## Decision

1. **Compile, then evaluate.** Authoring produces a JSON *source* (scene tree + semantic cue tree).
   `compile(source)` resolves layout and text metrics, resolves named targets to bounds, expands every
   semantic action into explicit **property tracks** (segments with t0/t1/from/to/ease), detects
   conflicting writes, and emits a JSON *compiled production*. `evaluate(compiled, ms)` is a pure,
   O(tracks·log segments) lookup — no replay, no globals, no DOM.
2. **Layout and text metrics are ours, done at compile time** with fontkit against bundled font files.
   The compiled production carries resolved boxes, baselines and per-grapheme prefix advances, so the
   player needs no font-metric code and measurement can never disagree between preview and export.
3. **Native SVG is the render target.** `renderSVG(compiled, frameState)` is a pure string function used
   by both the browser player and the exporter. SVG beat DOM on parity (shadow/filters match resvg) and
   beat Canvas on inspectability (named `id`s, vector output, static-SVG export for free).
4. **Export renders offline with resvg** and pipes raw RGBA to FFmpeg. No browser in the export path.
   Chromium stays in tests only (player parity, visual regression).
5. **Camera is a pure transform** (cx, cy, zoom) evaluated like any track; the cursor actor lives in
   world space for targeting and is drawn in screen space (projected through the camera) at constant size.
6. **Determinism rules:** time is integer ms on the timeline; randomness only via a seeded PRNG at
   compile time; numbers are rounded to 3 decimals when serialized into SVG.

## Departures from the brief

- **One package, modules per layer** (`src/{layout,timeline,compile,render-svg,player,export,cli}.ts`)
  instead of seven pnpm workspace packages. The layer boundaries are kept (compile/evaluate/render have
  no DOM imports; enforced by a test), so splitting later is mechanical.
- **JSON Schema + Ajv deferred** to the Distribution milestone; Phase 1 validates structurally in the
  compiler and reports machine-readable diagnostics.
- **Layout per prop state** (states that resize/relayout, needed for H03) is deferred; in Phase 1 states
  change paint properties only.

## Risks

- resvg throughput (~270 ms/frame at 1080p with blur) → worker-thread parallel rendering is the planned
  fix; measured before adding.
- Browser and resvg text differ by antialiasing only *for the bundled fonts*; scripts that need system
  fallback fonts (CJK, emoji) are untested.
- Hand-rolled layout must stay small (stack + absolute). If requirements grow, evaluate Yoga.

## Addendum (2026-12-19) — state-driven layout

Prop states may now override layout (`width`, `height`, `x`, `y`, `hidden`, `layout.{gap,pad,align,dir}`)
as well as paint (`fill`, `stroke`, `opacity`, `radius`).

- **Layout epochs at compile time.** Each `state` cue re-runs layout on the authored tree with every
  instance's active state applied (`applyStates`) and typed text preserved. Epoch 0 stays the render
  structure; later epochs contribute only boxes.
- **Boxes become tracks.** Any node whose box differs between the outgoing and incoming epoch gets
  `bx/by/bw/bh` segments (ease `layout` = cubic-bezier(0.2,0,0,1), 650 ms default). Every node is absolutely
  positioned, so interpolating each box independently keeps children aligned with their parents. `evaluate`
  is unchanged and still pure; the renderer reads `boxAt(node, values)`.
- **`hidden` = laid out, takes no space, not drawn.** A hidden node waits in the slot it will open into, so
  entering content fades (`vis` track) in place while the space opens; leaving content clears in the first 30 %.
- **Identity.** Node ids never change across states, so "the same object" is literal: the title, thumb and
  badge of an order card are the same nodes in summary, detail and confirmation.
- **Targets resolve against the layout in effect at the cue's time** (the destination of any transition in
  progress). `camera.fit` frames the target as it will be when the camera lands. Targeting a part that is hidden
  at that moment is a `hidden-target` warning.
- Known limit: cues are compiled in script order; a state change in a later `parallel` branch that lands
  *earlier* in time than an already-resolved target triggers a `layout-order` warning instead of re-resolving.
- Not covered: font-size/text-content changes as interpolations (swap via `hidden` instead), shared-element
  morphs between *different* nodes, and clipping during collapse (content fades rather than being masked).

## Addendum (2026-12-19) — masked collapse and shared-element morphs

**Masked collapse.** When a relayout toggles visibility inside a clipping container (`clip: true`),
the container's moving edge is the mask; nothing fades while the box is visibly larger than what's in it:
- content entering alone is visible at once and revealed by the growing edge (`vis` over the first 12 %);
- content leaving alone stays until the edge has closed over it (fade 60–100 %);
- content replaced by other content stays while the edge closes, then the two swap (old 65–100 %, new 75–100 %).
Outside a clip the old crossfade remains (leave 0–30 %, enter 30–90 %). Visibility tracks are written only
for nodes whose *own* `hidden` flag changes, so subtrees no longer double-fade.
Evidence: on the follow production the card's bottom edge never runs past its lowest visible content
(minus padding) on any 60 fps frame of expand or collapse: worst case 0.00 px. Reverting to the old timings
gives 89.2 px and the test fails.

**Morph = explicit identity across different nodes.** `morph(a, b)` (and `cursor.drag(a, b, { carry: true })`)
compiles to ordinary tracks:
- relayout with `a` forced hidden and `b` forced shown (a's slot closes, b's opens, neighbours reflow);
- a's *surface* (box, radius, fill) interpolates to b's resolved box; a's *content* rides a uniform content
  transform `p → p·cs + (ctx, cty)` mapping a→b and fades out (10–45 %, ease-in);
- b is shown at once with its surface hidden (`so` = 0); b's box tracks a's surface (so b's clip follows the
  flight); b's content starts mapped onto a and settles to identity, fading in 40–75 %;
- surfaces hand over in the last 25 % (a `so` 1→0, b `so` 0→1) and a becomes hidden at the end;
- both are `lift`ed while in flight: the renderer draws lifted nodes after the scene, carrying their
  ancestors' opacity and translation (not ancestor scale), so a row can fly out of a clipped window into a phone.
New per-node tracks: `so`, `co`, `cs`, `ctx`, `cty`, `lift`. `evaluate` is unchanged.
A drag with `carry` uses the same ease and timing for the cursor and the morph, so the cursor stays on
the centre of the moving surface (the test checks every frame, error under 0.5 px).

Limits: uniform content scale means content is matched on width, not height. Shadows hand over by
crossfade, not interpolation. Lifted flight ignores ancestor *scale* transforms. A morph's destination must
be at rest (not itself mid-transition).

## Addendum (2026-12-19) — parallel export

- **Decision:** keep one pure `renderSVG` on the main thread and parallelize only rasterization, in a
  `worker_threads` pool running plain-JS resvg (no TS loader in workers). Frames are delivered in order through a
  bounded window, so memory stays at ≈ 3 × workers frames and the encoder sees the identical byte stream.
- **Evidence:** byte-identical per-frame RGBA and MP4 between 1 and N workers (test + full follow.ts run);
  follow.ts 186 s → 28–33 s on a 10-core Mac (shadow-region fix + 9 workers).
- **Shadows:** resvg's Gaussian blur dominates (288 ms full vs 26 ms without shadows on a 720p follow frame).
  Sizing the filter region to the blur reach instead of ±50 % of the box cut ~21 % with no visible change. A
  layered-rect approximation was measured and rejected (≤20 % faster, SSIM ≥ 0.995 but not identical).
- **Rejected:** child processes (more startup and IPC for no gain), Chromium-based capture (slower, not offline).

## Addendum (2026-12-19) — animated WebP / GIF and standalone SVG

- **Encoder:** `sharp` (prebuilt libvips 8.18 with libwebp 1.6, cgif, libimagequant), an npm dev dependency with
  no system install and no cost. Homebrew ffmpeg has no WebP encoder at all; its GIF path needs a two-pass palette
  graph. One encoder for both formats keeps one code path.
- **WebP is lossless by default.** Lossy q90 visibly streaks flat UI areas between frames (measured mean error
  2.36/255; seen in Chromium's own decoder), lossless costs ~30 % more bytes.
- **Timing:** delays are derived from the running total on each format's clock, so total duration is exact to one
  tick; encoders merge identical consecutive frames without changing timing.
- **Standalone SVG:** text is outlined with fontkit (the layout measurer's shaping) instead of embedding fonts
  (~2.7 MB of TTF per frame) or relying on installed fonts.

## Addendum (2026-12-19) — portable production, directions, engine gaps

- **Parameters as placeholders, bound before layout.** `{{name}}` in any Source string, declared in
  `source.params`. Alternatives rejected: functions (not data-only), JSON-pointer patch files (break when the
  tree changes). Binding before layout means the representative changes go through the same measurement,
  layout, targeting and overflow checks as hand edits.
- **Theme = colour parameters.** No separate theming system: props paint with tokens, `production()` declares
  them. One mechanism for brand copy and brand colour.
- **Directions compile away.** A preset fills unset cue fields, adds holds and applies a uniform tempo after
  compile; the output is explicit tracks (R11 "no hidden timing changes after compilation").
- **Schema from types.** `ts-json-schema-generator` + Ajv; a test fails if the committed schema is stale.
  Security does not depend on validation alone: the renderer escapes every interpolated value.
- **Interruptible layout motion.** Evaluate already plays the latest-started segment, so a relayout or morph
  may take over a running layout move; its `from` is the earlier segment's value at that instant. In-flight
  morph destinations move on the morph's clock and the flight is re-aimed. Other overlaps stay errors.
- **Camera follows its fit targets** until the next camera cue (union of boxes; hidden targets drop out).
- **Numbering:** brief-4 hero numbers differ from the product brief's H01–H06. Hero 05 here = brief H04 REUSE
  + R11 presets.

## Addendum (2026-12-19) — hero moments and publishing

- **Camera hand-off.** Segments from a camera cue may take over the camera's fit-tracking segments; ties at the
  same instant keep compile order, so the newest cue wins deterministically. Camera cue vs camera cue still
  conflicts.
- **Publish = static folder.** `--publish` writes index.html + an IIFE player bundle (Vite at publish time) +
  fonts beside the exported formats. No server-side code, no module loader; any static host works. Rejected: a
  ZIP package (optional per the brief) until there is a consumer for it.

## Addendum (2026-12-19), rehearsal and reference productions

- **Inspector is read-only and wraps the player.** It adds an SVG overlay and a cue timeline around
  `<ui-production>`, with its model in DOM-free `rehearse.ts`. Rejected: an editor. Authoring stays in source;
  the inspector answers "what is where, when, and why".
- **Screen layers are a render concern only.** `screen: true` top-level layers are drawn after the camera
  group; layout, targeting and tracks are unchanged. Camera framing can leave room for them with `area`.
- **Off-canvas culling in the renderer**, exact (skipped only where no scale applies), because resvg aborts the
  process on filtered/clipped content wholly outside the canvas. Output elsewhere is byte-identical.
