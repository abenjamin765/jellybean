# Baseline production — Stageshow

Story (shared with the Phase 1 slice): headline "Find anything." and a search panel appear; the cursor
clicks the search field; types "quarterly report"; three results reveal with a stagger; the camera
pushes in on the first result; the cursor clicks it and it highlights; the camera resets. 1280×720, ~7 s.

Built with the Stageshow kit copied verbatim (MIT, `baseline/stageshow/kit`, 13.5k lines incl. CSS) —
the kit's documented install path is to copy `kit/` into your project.

## Effort

| | |
|---|---|
| Story code | `SearchDemo.tsx` 52 lines + `demo.css` 12 lines |
| Harness | `main.tsx` 6, `index.html` 4, `vite.config.ts` 3, `film.mjs` 27 (frame capture → MP4) |
| Files | 6 authored + the copied kit |
| Deps | react, react-dom, lucide-react, vite + @vitejs/plugin-react, playwright |
| Time (agent, familiar with kit source) | ~4 min authoring, ~6 min getting deterministic capture working |
| Output | `out/baseline-stageshow/baseline.mp4` (210 frames @30 fps, 85 ms/frame captured in Chromium) |

Run: `node baseline/stageshow/film.mjs`.

## What was painful

1. **Time is split across three places.** Script `await`s, CSS transition durations in `demo.css`
   (600 ms reveal), and component defaults (Camera 1100 ms, Collapse). The script's timing does not tell
   you when something is visibly done; changing pace means editing CSS.
2. **No seek.** Frame N is reached only by stepping the virtual clock through every earlier frame. Previewing
   4.2 s means replaying 4.2 s. There is no API to ask "what is the state at t?".
3. **Determinism by monkey-patching.** `installVirtualClock` replaces `setTimeout`, rAF, `Date` and freezes
   WAAPI. Our first capture hung: Playwright's `waitForFunction` polls on the page's rAF/timers, which the
   clock had frozen. Had to poll from Node instead.
4. **Export requires a browser**, and Stageshow's own `film.mjs` produces contact sheets/stills, not video;
   the MP4 path is hand-written.
5. **Kit scale.** Default kit type/spacing is designed for small embedded stages; at a 1280×720 design size
   the field text is ~13 px and the cursor small (see `out/baseline-stageshow/sheet.png`). Matching the target
   fidelity needs token overrides.
6. **Targets come from live DOM measurement** (`a.rect('result-0', {layout:true})`), so a camera move can only be
   computed after the result has painted; authoring order is constrained by measurement.

What was good: named targets (`a.click('search')`) and `a.type` read beautifully; cursor arcs and easing are
tasteful out of the box; the result looks polished with almost no motion code.

## Comparison with the Phase 1 slice

See `docs/STATUS.md` → "Baseline vs slice" for the same story authored on our API.
