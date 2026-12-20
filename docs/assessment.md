# What it simplifies, and what remains hard

This rests on the eight productions in `examples/`, the Stageshow baseline (`docs/baseline.md`), and the test suite (88 tests). Every number below was measured in this repository. The tests and commands that produced them are listed in `docs/STATUS.md`.

## The productions measured

Counts are non-blank, non-comment lines, excluding imports. "Scene" means one-off props and layout written for that film. "Script" means `production()` plus the cue script.

| Production | Scene | Script | Cues | Length | Explicit track segments compiled | Library props reused |
|---|---|---|---|---|---|---|
| search (Phase 1) | 3 | 20 | 13 | 10.0 s | 70 | 3 |
| follow (shared element) | 28 | 21 | 12 | 13.0 s | 284 | 6 |
| assemble (hero 01) | 21 | 19 | 17 | 8.3 s | 499 | 6 |
| impossible (hero 04) | 22 | 18 | 9 | 9.8 s | 205 | 2 |
| **ref-commercial** | 16 | 27 | 18 | 9.4 s | 118 | 5 |
| **ref-walkthrough** | 49 | 17 | 36 | 30.1 s | 221 | 3 |
| **ref-casestudy** | 34 | 24 | 30 | 17.4 s | 109 | 5 |

All seven compile with zero diagnostics.

## What it simplifies

**1. Choreography is short and says what happens, not how.**

- The three reference films have scripts of 17–27 lines for 9–30 s of motion.
- The compiler expands that into 109–499 explicit, eased track segments that nobody wrote by hand.
- In the Phase 1 comparison, the same story took 28 lines here versus 64 lines plus a 40-line capture harness with Stageshow. With Stageshow, timing was split across script, CSS and component defaults (`docs/baseline.md`).

**2. Props pay off once they are reused.**

- The baseline comparison was honest that the first story broke even once prop code was counted.
- Across the three reference films, `AppWindow`, `SideNav`, `StatCard`, `BarChart`, `SearchBar` and `Button` were reused without changes: 3–5 library props per film.
- One-off scene code ranged from 16 lines (commercial) to 49 (walkthrough, which needed a form and member list the library doesn't have).

**3. Layout changes don't break the choreography.**

- Cues aim at ids, not coordinates. When a state relayouts the scene, boxes animate and later cues re-aim.
- `test/changes.test.ts` shows four representative edits re-flowing automatically, with no script edit: a longer headline, a moved/resized target, a replaced collection, and a theme swap. A removed row becomes a `missing-target` error instead of a silent mis-aim.
- The engine also handles cases that are hard to get right by hand: six morphs in flight into one container (hero 01), a camera that keeps framing targets through relayouts, and camera/relayout hand-offs at the same instant.

**4. One source, every format, same frames.**

- `test/publish.test.ts` seeks the embedded player and compares it with the PNG, MP4, WebP and GIF at the same instant. SSIM is 0.994–1.0.
- MP4 output is byte-identical at 1, 4 and 9 workers.
- Parallel export cut the follow demo from 186 s to about 30 s on 9 workers.

**5. Pacing is a parameter.**

- The same 12-cue choreography runs 10.6 s under `commercial` and 19.6 s under `tutorial` (hero 05), with the same targets in the same order.
- The case study defines its own `editorial` direction in one line.

**6. Random access makes rehearsal cheap, and rehearsal found real bugs.**

`evaluate(c, t)` is pure, so the inspector and contact sheets can show any moment instantly. Each reference film's first contact sheet exposed a problem the script alone didn't reveal:

- **Commercial:** the title card zoomed with the camera, leaving giant half-faded text over the product.
- **Walkthrough:** the camera framed the form under the step panel, hiding the Send button.
- **Case study:** the frame crashed the rasterizer (off-canvas shadow or clip), which the contact sheet hit at t = 0.

Each became a fix with a test that fails without it.

## What remains hard

**1. Every new genre found missing abstractions.**

Each reference film needed one to four engine or library additions before it looked right:

| Production | Missing piece found | Status |
|---|---|---|
| commercial | Centring a stack along its main axis | fixed: `justify` |
| commercial | Layers fixed to the screen | fixed: `screen: true` |
| walkthrough | Camera framing that leaves room for fixed UI | fixed: `camera.fit({ area })` |
| walkthrough | Pointing at a control | fixed: `highlight()`, animatable `strokeWidth` |
| walkthrough | Buttons and nav selection | fixed: `Button`, `SideNav` states |
| case study | Content entirely off canvas | fixed: renderer culls it |

The library is young, and a fourth genre (say, a mobile onboarding flow or a data story) should be expected to find more.

**2. Text is the weakest area.**

- A text node holds one string. A caption that changes per step needs one node per line, revealed and hidden in turn (walkthrough, case study).
- *Since:* text wraps (`maxWidth` or `width`), aligns, and clamps with an ellipsis. Line breaks match Chromium in 72 of 72 test cases. Typing into wrapping text grows its container smoothly. Productions can declare their own font families and italic faces, and a state can switch a text's weight. That weight change is a step, not a tween, because static font files can't interpolate.
- *Since:* a text score (rest, hold, rush, stress, soften, reveal, enter) gives word reveals real emphasis and typing a human cadence, from a few marks per text; words are addressable as `id.w{i}`.
- Still open: there's no fallback chain (a missing glyph only warns), no hyphenation or `overflow-wrap: anywhere` (a long URL overflows as in Chrome's default), and bidirectional text and CJK are untested.

**3. Composition still involves coordinates and trial.**

- Full-frame layers are positioned by hand: the guide at `x: 900`, case-study sections at `80 + i × 1320`.
- The commercial's window was first too short for its content. The compiler's `overflow` warning caught it (470 → 500 px), but the fix was manual.
- Overflow messages name anonymous wrappers, e.g. `"hero.app._2" overflows "hero.app"`, which are hard to map back to source.

**4. States are exclusive, so combinations get spelled out.**

- A node has one active state.
- The walkthrough's main area needed four states that each restate the visibility of every panel. A small `show('!general', 'team', 'team.form')` helper lived in the example. Layered or additive states would remove that.

**5. Judging time is left to the author.**

- Durations come from cue defaults, cursor travel and the direction.
- Under the tutorial preset, the four-step walkthrough came to 30 s, which is readable but long. There is no way to ask for a target total length or to see where the time goes except the inspector's timeline.

**6. Helpers lose their names in the timeline.**

`highlight()` compiles to plain `set` cues, so the inspector's timeline and contact sheets show "set invite" rather than "highlight invite". Composite cues have no label of their own.

**7. Known engine limits** (from `docs/STATUS.md`, still open):

- images are PNG/JPEG only (no WebP in resvg) and need an explicit size
- no z-order beyond tree order
- the cursor aims at a target's resting box, not where it is mid-animation
- other aspect ratios need a declared layout variant (`layouts`); nothing reflows automatically
- shadows dominate rasterization cost
- the player redraws the whole SVG each frame (fine at current scene sizes)
- MP4s are not yet checked in PowerPoint, Keynote or Google Slides

## Second film from a captured library (Clio, 2026-12-19)

The test: once a product library exists, how long does a *second* film take? The Director thread made the first Clio film. I wrote a different one, "the photographer checks the wedding's portrait plan" (`products/clio/films/plan.ts`, local, gitignored), using only `products/clio/lib` and its manifest.

- **Time:** 1 min 25 s on the wall clock, from reading the manifest to an acceptable 11.5 s MP4: 30 lines of code, 3 renders, MP4 export 29 s. The engine renders 42 ms per frame.
- **Caveat: the time is optimistic.** I built the library an hour earlier and knew its part paths, and an agent types fast. For a person new to the library, reading the manifest's paths is most of the work. The meaningful numbers are 3 renders and 2 hand workarounds.
- **First film, for comparison:** the Director's files for the first film carry mtimes from 20:17 to 20:31 (about 14 min). That film included art direction, a critic pass and image backdrops, and had 6 library gaps to work around. Its full elapsed time isn't recorded in the repo, so the two aren't strictly comparable.
- **Gaps and workarounds hit:**
  1. There's no plan-page title prop. `ShootHeader`, with its text overridden, stands in: same type and layout, and the button label becomes "Approve this plan".
  2. The nav was captured on Overview, with no "current page" option, so I moved the highlight by hand. The Director hit the same gap.
  3. There's no full-page backdrop, so the film uses a flat page colour instead of Clio's gradient.
  4. The "Approve this plan" click has no after-state, so the film ends on the press.
  5. Shot-list rows have no hover state.
  6. 20 overflow warnings from captured text widths. Nothing visible, but noisy.
- **After step C (same day):** I re-made the film on the improved library with no hand patches (`plan-v2.ts`, 12.7 s):
  - the nav's current page is a captured state,
  - the plan page has its own header,
  - the backdrop is the captured page gradient,
  - rows play their captured hover,
  - "Approve" morphs into the captured "approved" after-state.

  Gaps 1–5 above are closed. Overflow warnings across the library are 66 → 15.
- **Verdict:** with a library, a short product film is now a few minutes of work for an agent, and the code is short and readable (screens as columns of props, cues addressed by manifest paths). What still costs time is the library's coverage: after-states, page-level props, a current-state option. That's the capture tool's job, and it's next.

## In one line

Describing what an interface does, and getting it identically in every format, is much easier here than by hand. Composing a new kind of film still means extending the library, and text and layout remain manual.
