# Status

_Last updated 2026-12-19 · branch `state-layout` (off `phase0-phase1`)_

## Runnable now

```bash
pnpm install
pnpm test                                   # 27 tests: timeline, determinism, choreography, validation, state layout, export, player (Chromium)
pnpm export examples/search.ts --mp4 --png 4200 --inspect 4200
pnpm export examples/order.ts --mp4 --inspect 3300     # H03 order card → out/order/video.mp4
                                            # → out/search/{production.json, poster.png, frame-4200.png, video.mp4} + JSON report
pnpm dev                                    # player at http://localhost:5173/player.html (run the export first)
pnpm experiments                            # Phase 0 rendering spike → experiments/out/results.json
node baseline/stageshow/film.mjs            # Stageshow baseline → out/baseline-stageshow/baseline.mp4
pnpm typecheck
```

Requires Node ≥ 20, ffmpeg/ffprobe on PATH, and Playwright's Chromium (pinned `playwright@1.64.0` → chromium-1248).

## Completed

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

## Verified capabilities (evidence)

| Claim | Evidence |
|---|---|
| Direct seek = forward playback = reverse playback = JSON round-trip, every frame | `test/core.test.ts` "determinism" — 571 frames hashed four ways |
| Same source compiles byte-identically | test "compiling twice…" |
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

## Risks / known gaps

- H03 partially met: one object, three forms, identity kept. Not yet: morphing *between different nodes*
  (shared-element), text-size interpolation, masking content during collapse (there's a ~150 ms beat where the
  card is larger than its remaining content).
- A state change placed in a later `parallel` branch but earlier in time gives a `layout-order` warning rather
  than re-resolving earlier targets.
- **No JSON Schema/Ajv yet** (R06); compiled JSON is validated structurally by the compiler only. Player trusts input.
- **No images** node type yet (R01). No z-order control beyond tree order.
- Cursor targets the layout box at rest; a target mid-animation (e.g. sliding in) is aimed at its final place.
- Camera zoom interpolates linearly in scale (fine ≤2×; use log-space for big zooms); no edge clamping.
- 60 fps playback not yet measured on a documented machine (the in-app browser pane throttled rAF to 30 Hz). `evaluate+renderSVG+innerHTML` ≈ 0.1 ms per call measured in-page, excluding paint.
- Animated WebP: local Homebrew ffmpeg lacks `libwebp_anim`.
- Text: bundled Inter only; no fallback fonts, no multi-line wrapping, no bidi/CJK testing.
- Player redraws via `innerHTML` each frame (fine at ~40 nodes; patch attributes if scenes grow).

## Next steps

1. Phase 2 hardening: JSON Schema for Source/Compiled + Ajv validation in CLI and player; reverse-seek property tests over random productions.
2. Shared-element transitions between different nodes; `image` node; z-order; crossfade tuning for collapse.
3. More props (button, toast, list, card) and `drag`; direction presets compiled to explicit cues (R11).
4. Worker-thread parallel export; GIF/WebP (img2webp) encoders; contact sheet CLI.
5. Two more reference productions (commercial, looping) to test reuse and the 50 % claim.
