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

## 02 · The world unfolds (maps)

**What it is.** 13 s, rendered through the WebGL depth renderer. A search field; "coffee" is typed; a pin drops on a
crossing; 40 streets grow out from it in order of distance; lots, parks and a river fill in; buildings rise; the
camera tilts 38° and the flat map is a paper city (three height bands of roofs on their own planes, each casting a
shadow); a blue route draws itself to a café marker; the camera comes down to it on a two-note chime.

**Hard or missing**
- **No way to draw a line on.** Streets and the route are what this film is about, and the engine had no draw-on.
  Streets became rectangles whose size (and, for the ones growing left or up, position too) are animated by hand;
  the route first had to be four rectangles, so it couldn't turn a corner smoothly, and one segment sat mid-block
  because my coordinates were off and nothing showed the path as a whole. Anything diagonal or curved was impossible.
- **Translucent layers went dark in depth.** Buildings fading in on their planes turned grey-brown mid-fade, and
  shadows were heavier than designed. The compositor multiplied resvg's already-premultiplied pixels by alpha a
  second time. This has affected every depth film with a translucent layer, including the commercial's shadows.
- **resvg crashed** on one frame: a group fading out while the camera was zoomed 2.6× on a child with a drop
  shadow (opacity group + filter). It aborts the whole process, so it can't be caught. I found the frame with a new
  `scripts/scan-frames.mts` and worked around it with a paper veil in screen space.
- **No extrusion.** "A dimensional miniature city" became floating roofs with shadows. It reads as a paper model,
  which suits the film, but buildings have no walls.
- **Depth is slow:** 4 min for 13 s (600 ms a frame, SwiftShader).
- No rotation, so no diagonal avenues.

**Engine changes (before film 03)**
- `trim` on paths (0…1) and `trace(t)` to draw a stroke on from its start. resvg ignores `pathLength`, so the
  renderer measures the path itself (`src/pathlen.ts`: lines, curves, arcs) and turns trim into a dash. The route is
  now one path with rounded corners.
- Depth compositor blends premultiplied pixels correctly (`src/gl.ts`).
- `scripts/scan-frames.mts`: renders every N ms at low res to find the frame that crashes the rasterizer.

**Still open:** extruded layers (walls); a renderer guard for the resvg opacity + filter crash; rotation.

## 03 · Follow your curiosity (visual discovery)

**What it is.** 13 s, flat. A picture of a reading nook; the cursor rests on it and a Save pill appears; on click
the camera draws back and 14 related pictures come out from behind it into a masonry grid; the cursor falls for a
lamp, the camera follows it across to a constellation of lights while the first collection shrinks and fades; a
board comes up under the new pictures, a title arrives, and the grid tightens into a mood board. All 25 pictures
are drawn from shapes and blur (13 kinds: nook, shelf, lamp, pendant, candle, string lights, sconce, window…).

**Hard or missing**
- **Draw order is layout order.** Pictures "emerging from behind" the hero were drawn over it, because the hero
  sits in the middle column and later columns paint later. The workaround was `lift` (an internal track morphs use)
  to pull the hero above the scene for 1.5 s. There was no way to say "draw this on top" without moving it in the layout.
- **Camera moves couldn't hand off.** "The camera follows it into a new constellation" is one gesture made of two
  fits (onto the lamp, then across to the new board). Starting the second before the first landed was a `conflict`
  error, so the first had to be cut short and the move had a visible seam.
- **The empty flight.** My first cut faded the old collection before the new one existed, so a whole second of the
  film was blank paper. That was a direction mistake, not an engine gap, but the contact sheet caught it and the
  cue list didn't.
- **Pictures are the expensive part.** Every picture is code. Blur (added after film 01) made the warm light work;
  without it the lamps would have been flat discs.

**Engine changes (before film 04)**
- `order` on any node: drawing order among siblings (animatable as a step), independent of layout.
- A camera cue that starts while another camera move is still running takes over from wherever the camera is
  (two cues starting at the same moment are still a conflict). The film's flight is now one continuous move.

## 04 · Better together (multiplayer design canvas)

**What it is.** 13.7 s, flat. A grey rectangle alone in a frame on a dotted canvas. Mika (teal) takes it and
shapes it into a card and rounds its corners; Jo (amber) writes "Field notes" and a subtitle; Ren (magenta) pulls up
swatches and paints the picture band and the button. On a 100 BPM groove, each person's selection colour follows
what they're touching, Mika draws the button, Ren adds a sun and Mika the hills. They gather round the card and leave
one by one. Each person has their own motion (Mika glides, Jo darts, Ren overshoots and settles) and their own
voice in the score (pluck, key ticks, pops).

**Hard or missing**
- **One cursor.** The engine's cursor is a single actor, so the three people are hand-built nodes (an arrow and a
  name tag) moved with `tx`/`ty`. That works, but none of the cursor's intelligence came with it: no aiming at a
  target, no click press, no hidden-cursor warning. Every position was a coordinate I computed.
- **`set` on a box doesn't move its children.** I resized the rectangle into the card with `set(card, bx/by/bw/bh)`,
  and the picture band inside it stayed where the rectangle had been. A `state` with the new geometry is the right
  tool (a relayout carries children), but nothing pointed me there.
- **No shadow animation.** The finished card should lift off the frame; shadows can't animate, so it got a hairline
  stroke instead.
- Selection chrome (from the design-tool work) did exactly what was needed: one per person, coloured, following.

**Engine changes (before film 05)**
- **Named cursors.** `production({ cursors: { mika: { color, label?, start? } } })`; every cursor cue takes `who`
  (`cursor.click('card', { who: 'mika' })`), and `set('cursor.mika', …)` drives one by hand. Each has its own
  position, visibility and shape, is drawn in its colour with a name tag, and starts hidden. Unknown names are an
  error. (The SVG renderer draws them; the depth HUD still draws only the main cursor.)

**Still open:** per-cursor motion personality (eases); shadow animation; `set` on box tracks could carry children.

## 05 · A thousand little memories (photo library)

**What it is.** 13.6 s, flat. An evening at the sea fills the frame; the camera pulls away and it becomes one
square in a day, a month, then three years of a library (1,008 drawn pictures, tinted by season, with month and year
headings that become legible at their own scale); a birthday candle catches the light with a soft halo; the camera
travels back through the years until that picture fills the frame, on one quiet piano note.

**Hard or missing**
- **Zoom was linear.** A 50× pull with linear zoom spends most of its time crawling at the wide end and rushes the
  close end. I built the move as a chain of six geometric steps, each with its own centre computed so the frame's
  edges slide steadily. It worked, but it's maths no author should have to do.
- **Blank frames.** The opening fade (a translucent group under a 10× camera) rendered as flat grey. resvg sizes an
  opacity layer to the group's whole content, and the year headings thousands of pixels away made it too large to
  draw. Off-screen text and paths were never culled (only rectangles and images were).
- **The film 02 crash is a different bug.** I tried the same fix there and a translucent group with a huge
  backdrop and a shadowed child still aborts resvg. That one stays open (the veil workaround stays).
- A thousand tiles compile in about 2 s and render at the usual speed. Scale wasn't a problem.

**Engine changes (before film 06)**
- **Geometric camera zoom.** `camera:zoom` now interpolates geometrically, and a pan made in the same move
  (`cx`/`cy` with the same start and end) travels in step with 1/zoom. The film's two big moves are now one cue each.
  This changes every film's camera slightly (fits now pan in step with their zoom).
- Text and paths wholly outside the frame aren't drawn, which fixed the blank frames.
