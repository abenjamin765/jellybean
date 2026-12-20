# Little Moments: retrospectives

One section per film, written after it was made. Each lists what was hard or missing, and what changed in the
engine before the next film. Renders: `pnpm export examples/little-moments/<film>.ts --mp4 --out out/<film>`.

## 01 · The perfect transition (music streaming)

**What it is.** 14 s. An invented cover ("Low Tide", Marlowe Ash) in the dark; its colours spill into the room;
on the downbeat of bar 4 the next track ("Glasshouse", Ines Vale) dissolves in, the room changes colour, the
clock resets, and the music crosses from a warm D-major pad to a brighter F-major groove without a gap.

**Hard or missing**
- **No blur.** "Colours spilling beyond the edges" is a blur. The first cut faked it with 30 translucent discs per
  cover, and the rings showed in every frame.
- **Text can't change over time.** The playback clock (3:01 → 3:12) used `set('elapsed', 'text', …)`, which the
  compiler accepted and the renderer ignored: the clock sat on 3:01 the whole film, with no diagnostic.
- **The `at()` trap.** My own `at(ms, a, b)` helper was a sequence, so `b` ran after `a`. Twice I wrote what read
  as "together" and got "one after the other" (a 7 s camera move; a progress knob that started when the fill
  ended). Every film writes a cue sheet in absolute time; the engine had no helper for it.
- **`set` accepted any property name and ignored the ones it didn't know.** The progress bar's `set('fill', 'width', …)`
  never moved (the box track is `bw`), and nothing said so. Found only by cropping a frame.
- **The stage root is silently renamed** to `stage`, so `set('world', …)` failed with "no node world;
  (none similar)", which says nothing about why.
- **Music is note-by-note.** No sustained instrument besides a pad, no piano, no volume automation: the
  crossfade between the two tracks is a hand-written gain per note. Workable, but a mixer it isn't.

**Engine changes (before film 02)**
- `blur` on any node (px), animatable with `set(t, 'blur', v)` and in states. The film now uses three blurred
  discs per cover instead of thirty rings.
- `set(t, 'text', s)`: a text node's string changes at that moment (counters, clocks).
- `at(ms, ...cues)` in `src/author`: cues start together at `ms` (a cue sheet line).
- A clear error when a cue targets the stage root.
- `set` now checks its property: `x`, `y`, `width`, `height` are aliases of the box tracks, and anything unknown is a
  `set-prop` error. (This changes `examples/commercial/styles.ts`, which set `x`/`width` and had silently done nothing.)
- `keys`: a soft piano voice (struck, slightly inharmonic partials, felt thump). Track A's melody uses it.
- Tests: `test/moments.test.ts`.

**Still open:** gradients (a radial fill would replace the full-frame "wash" rects); mixer-style gain automation.
