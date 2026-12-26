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

## 06 · Somewhere else (stays listing, depth)

**What it is.** About 13 s, rendered in depth. A listing card for an invented A-frame cabin sits among two ghosted
neighbours. The camera walks into its photograph until the photo fills the frame, then the picture comes apart into
planes (sky, hills, the cabin, a stand of firs, near grasses) and the camera drifts in among them with a slight orbit,
the way a photograph becomes a place. It pulls back out to the card, which settles into its row.

**Hard or missing**
- **`camera.fit` can only contain.** A 4:3 photo in a 16:9 frame always left bars at the sides. To "step into" a
  picture the camera has to cover it, cropping the long side. I computed the zoom by hand (W/PW × 1.06).
- **Planes need to stay inside the photo frame.** Each depth layer is clipped to the photo rect so nothing spills
  onto the card while the planes separate. That worked, but the near plane passes through the camera at the deepest
  point, so its z had to be tuned by eye.
- **Depth is still slow.** About 600 ms a frame in software WebGL; a 13 s film takes several minutes. Fine for
  finals, painful for iteration, so I worked on the flat sheet and rendered depth once.

**Engine changes (before film 07)**
- **`camera.fit(target, { cover: true })`** fills the frame with the target and crops its longer side (the max of
  the two zoom ratios instead of the min). The film keeps its hand-built zoom (the depth render was already
  done), but that move is now one cue for anyone else.

## 07 · Everything finds its place (block editor)

**What it is.** 13.5 s, flat. Fragments of an invented travel page ("Weekend in Lisbon": a callout, three to-dos, a
tiled picture, a quote) float apart at different scales, with distant ones softly blurred. A cursor picks up the
heading by its six-dot handle and sets it at the top; the others respond and fall into place one by one, each with a
rising note, while the camera comes closer. The cursor drags the last to-do to the top of the list, it ticks, and its
neighbours make room. Then silence for two seconds before the signature.

**Hard or missing**
- **Moves couldn't be interrupted.** Every fragment drifts slowly while it waits, and is then called into place.
  The engine treated the drift and the settle as two cues fighting over `tx`, so I had to give each drift an
  exact end time that matched its settle's start. That's bookkeeping, and any retime broke it. Real interfaces
  interrupt motion all the time.
- **Draw order during a carry.** The heading passes under other fragments while it's carried. I moved fragments out
  of its path instead; `order` is static, so it can't be raised for the duration of a drag.
- `morph` between two keyed pages did "the others make room" in one cue, with no extra work. The block reorder
  was the easiest part of the film.

**Engine changes (before film 08)**
- **`set(..., { interrupt: true })`** takes over a move still running on the same property, from wherever it is at
  that moment, instead of reporting a conflict. Overlaps without it are still errors. The film's drifts now just run
  long and the settles take over.

## 08 · That song (song recognition)

**What it is.** 13.9 s, flat. In the dark, an unfamiliar song plays as if through a wall. A small white disc with a
five-bar glyph appears; a fingertip presses it. Rings leave it on every beat, the glyph moves with the music, and
thirty-odd fragments of sound (small bars and dots, the farthest softly blurred) gather around it and twinkle with
the rhythm. The rings reverse and draw in, the fragments fall into the disc, and the song stops. Half a second of
silence. The disc opens into invented artwork ("Paper Moons", Oda Wren), the blue light turns warm, and the same
song returns close and full: pads, bass, a plucked counter-line, kick and hats.

**Hard or missing**
- **No way to make a sound distant.** The whole idea is a song heard from across a room that then comes into focus.
  Every voice was bright and present; gain and reverb alone just made it quieter, not farther. I added a low-pass
  to sounds during the film (see below). The spectrogram now shows the change clearly: dull until 6 s, open after.
- **Clicks already press their target.** My own "press" on the button collided with the one `cursor.click` does.
  The conflict error made that clear at once, but the helper's docs don't say it.
- **Clicks couldn't carry a sound.** The cue type supported a sound at the moment of impact, but the cursor helpers
  didn't let you pass one, so I spread a raw object into the cue.
- **Repeats are loops by hand.** Pulses on every beat, a flicker on every third beat per fragment, the glyph's bounce:
  each is an array map over a beat list I computed myself, and the same tempo lives separately in the music code.
  It works, and it reads fine, but a shared beat grid would remove a class of off-by-one timing.
- **Resizes grow from the top-left.** The disc opening into the artwork reads as "opening" only because it's quick;
  a state transition can't anchor at the centre.

**Engine changes (before film 09)**
- **`lp` on any sound:** a low-pass cutoff in Hz (two one-pole stages), for muffled or far-away sound.
- **Cursor `move`, `click` and `drag` take `sound`**, placed at the moment of impact.
- Fixed a type error I introduced in film 05 (`findLast` isn't in the project's target library).

**Still open:** a shared beat grid for picture and music; centre-anchored resizes.

## 09 · One little victory (language lesson)

**What it is.** 12.9 s, flat. A warm, chunky lesson screen (invented palette and layout): "Ella bebe ___ por la
mañana." A fingertip picks up the "café" tile; it lifts, starts toward the gap, stops and wobbles, then commits and
drops into place with a bounce while the CHECK button wakes up. A tap, a held breath of silence, then a "Correct!"
sheet springs up, the tile turns mint, sunlight spreads from the badge, confetti bursts and tumbles, and the
progress bar overshoots to full on a rising chime. The whole screen settles with one small bounce.

**Hard or missing**
- **Paths were long.** The tile lives at `page.bank.cafe` and lands at `pageB.sentence.cafe`; I wrote `page.cafe`
  first and got "no node". The engine already accepted a unique suffix, but not a path with groups left out.
- **Confetti couldn't tumble.** There was no rotation anywhere in the engine, so the first cut had paper that slid
  without turning, which reads as stiff.
- **Keyed morph across parents worked first time.** The tile moves from the word bank into the sentence, the bank
  leaves a sunken placeholder and the slot disappears, all from one `morph`. The hesitation before it is plain
  `tx`/`ty`, and `interrupt` let the morph take over from it cleanly.
- `cursor.click` pressing the button for me was exactly right here.

**Engine changes (before film 10)**
- **`rotate`** (degrees, about the box centre) as a node property and an animatable track. The film was re-rendered
  with tumbling confetti.
- **Targets may leave out groups in between** (`page.cafe` finds `page.bank.cafe`) when that's unambiguous;
  otherwise it's an `ambiguous-target` error, as before.

## 10 · A little more curious (search)

**What it is.** 14.4 s, flat. A plain white page, a search field, a blinking caret, and "why is the sky blue?" typed
with a human rhythm. Enter. The field stretches into a glowing horizon as the camera pulls back and a night
atmosphere rises around it. The letters lift away one by one and become motes of light. A sun brightens and a beam
crosses the sky; everywhere it passes, small blue particles scatter outward and the sky turns blue, while a few warm
motes carry on to the horizon and leave a dusk glow there. Then everything gathers back: the letters return to the
line, the horizon contracts into the field, the page goes white again.

**Hard or missing**
- **Text couldn't come apart into letters.** Words were addressable (`q.w2`) but not letters, so there was no way to
  send each letter off on its own. I added letters during the film (below). Because splitting replaces the text node
  with its letters, typing and splitting can't share one node: the film types into `q` and swaps to an identical
  `qs` at the moment the letters lift.
- **No gradients.** The night sky and the blue sky were first built as stacked bands under a large blur, the same
  trick as films 01 and 08. It looked fine, but it's slow and imprecise, and this was the third film to need it.
- **Crossfades go grey.** Fading a dark scene over a white page passes through flat grey. I shortened the fades;
  blend modes would solve it properly.
- Particles emitted along the beam took no special support: each one's start time is its position along the line.

**Engine changes (before film 11)**
- **Letters are addressable** as `text.c{index}` (by grapheme, spaces skipped), each at its place in the line, the way
  words are as `text.w{index}`.
- **Gradient fills and strokes:** `linear(180deg, #a, #b 40%, #c)` and `radial(#a, #b)`, drawn as SVG gradients.
  Two gradients of the same kind and stop count tween stop by stop. The film's sky and ground now use them.

**Still open:** blend modes (screen / add for light); typing into text that is later split.

## 11 · Done (task board)

**What it is.** 12.6 s, flat. A five-list board for an invented "Studio move" on a dusk gradient, seen close. A
cursor picks up "Book the van": the card tilts, grows slightly and its shadow deepens as it lifts. The camera travels
with it past Review while Doing closes the gap behind it and Done opens a space at the top. It settles flat, a green
check pops in, the first label turns green, and the camera breathes out to show the whole board on a low chord.

**Hard or missing**
- **Shadows couldn't animate.** A lifted card is mostly its shadow. Shadows were static, so I added animatable
  `shadowY`, `shadowBlur` and `shadowOpacity` during the film.
- **During a morph, the destination is what's drawn.** I tilted and lifted the source card and saw nothing: the
  morph draws the destination's card in flight. The lifted look has to be handed to `boardB.van` as the move starts.
  It works, but it isn't obvious, and nothing warns you.
- **Repeated keys mix cards up.** I keyed the parts of every card ('title', 'chips', 'foot'). Keys are global, so
  the morph matched one card's title to another's, and text flew between cards. Removing the inner keys fixed it.
  Duplicate keys should be an error.
- **A carried card passes under the next list.** Lists draw in order, so the card went behind Review. `lift` (the
  engine's internal "draw above everything") fixed it, but a lifted node fades separately from its group, so it
  stayed bright in the closing fade until I dropped it again.
- **The resvg crash came back** (frame 100: a translucent world, card shadows, a backdrop much larger than the
  frame, under a 1.5× camera). This time it reproduced on a single frame, so I could find the cause.

**Engine changes (before film 12)**
- **Animatable shadows** (`shadowY`, `shadowBlur`, `shadowOpacity`), also on rects that start with none.
- **Huge rects are trimmed to the frame** before drawing (only edges outside the frame move). This fixes the resvg
  panic from film 02 too: the film 02 fade that crashed now renders without its workaround. Gradients are now laid
  out in user space, like CSS, so trimming doesn't shift them.

**Still open:** an error for duplicate keys; a warning when a cue animates a morph's source while the morph runs.

## 12 · The little heart (photo sharing)

**What it is.** 12.9 s, rendered in depth. An invented post (a lemon tree in a blue courtyard, drawn with
gradients) in a feed. A fingertip double-taps; a white heart pops out of the picture. Then it lifts off the photo
and the camera swings around it: it is an object, with a shaded edge, casting a shadow onto the photo. The camera
follows it home as it shrinks, flattens and turns red on a falling arpeggio, and it lands in the like button,
which fills red with a bounce while the count ticks from 1,204 to 1,205.

**Hard or missing**
- **No extrusion.** The heart's thickness is eight copies of its outline stacked 5 units apart in depth, shaded
  from white to lilac. It reads as solid from the side, but each slice casts its own shadow, so the shadow on the
  photo has faint rings. A real extrude (an outline with a depth) would be one layer with one shadow.
- **Depth had no stills.** Checking one depth frame meant rendering a film. For this film I rendered a 2 fps depth
  preview (26 frames, 40 s) to judge the camera, which worked, but it's a workaround. Fixed below.
- **Orbit moves what you're looking at.** With the camera swung 30°, the raised heart slides off the frame centre
  (by its height times the sine of the angle). I offset the camera target by hand; the camera can't yet aim at a
  point that's raised.
- **Path sizes are fixed by their `d`.** The heart had to be written out at 240 px (I scaled the path numbers in
  the film); `width`/`height` on a path don't scale its drawing.

**Engine changes (after the last film)**
- **`--png` with `--depth`** renders stills from the depth renderer (one page, about 30 s including start-up).
- **Duplicate keys are an error** in a morph (from film 11).

## The series

Twelve films, 12.6–14.4 s each, all with invented content and synthesized sound, about 2 minutes 40 seconds in all. Three used
the depth renderer (02, 06 and 12). Engine tests grew from 195 to 219.

**What the engine gained, in the order the films asked for it**
- Picture: blur (01), text that changes (01), path trim (02), draw order (03), named multiplayer cursors (04),
  off-frame culling and geometric zoom (05), `camera.fit` cover (06), interruptible moves (07), rotation (09),
  letters as targets (10), gradients (10), animatable shadows (11), huge rects trimmed to the frame (11).
- Sound: the keys voice (01), low-pass for distant sound (08), sounds on cursor actions (08).
- Authoring: parallel `at()` (01), `set` validates its property (01), camera hand-off (03), clear errors for the
  stage root and unknown cursors, targets with groups left out (09), duplicate-key errors (11).
- Rendering: correct alpha in depth (02), the resvg panic found and fixed (11; worked around since 02), depth
  stills (12).

**What kept coming up**
- **Missing paint** was the commonest gap: blur, gradients, shadows, rotation. Each was faked first (rings of
  discs, banded blurs, a second card) and each fake cost more time than the real feature took to add.
- **Silent no-ops were the costliest bugs.** `set` on an unknown property, `text` that was ignored, duplicate keys:
  each produced a wrong film with no message. Turning them into errors helped more than any new feature.
- **Morphs are the engine's best tool**, used in 07, 09 and 11 for "the others make room". The rough edges are
  around them: global keys, and the fact that the destination is what's drawn in flight.
- **Time is written by hand.** Every film is a cue sheet in absolute milliseconds plus beat maths for the music.
  A shared beat grid for picture and sound is the biggest remaining authoring gap.

**Still open:** a beat grid; blend modes; extrusion; centre-anchored resizes; a warning for animating a morph's
source; a camera that can aim at a raised point; per-cursor eases; named cursors in the depth HUD.

# The re-shoot

After the first cut, the notes were: things came apart from the cursor during camera moves, some interactions felt
unnatural, some UI flickered or disappeared, some transitions were jagged, and drawn pictures stood in for
photography. So the engine changed first, then all twelve films were shot again in order, with stock photographs
(Pexels, credited in `photos/CREDITS.md`) wherever a film shows a photo or a product image.

## What was wrong, and why

- **Carried things drifted off the cursor.** Every carry (07's heading, 09's tile, 11's card) was two moves written
  separately: the item on one curve, the cursor on another (the cursor's own move even arcs). They start and end
  together and part in between. Worse, `cursor.move` aimed at a node's layout slot, not where it was drawn, so a
  fragment floating 400 px from its slot was aimed at the slot.
- **Hand-offs stopped dead.** When a move took over a running one (an interrupt, a camera fit replacing another),
  it started from where the first had got to, but from rest: the motion stopped and started again in one frame.
  The camera was worse: the new move started from the raw tracks, not from the zoom-corrected view on screen, so
  03's camera jumped 10 px at its hand-off.
- **Morphs started from the slot.** A morph's destination began at its partner's layout box, ignoring any
  translation the partner carried. 09's lifted tile snapped back 150 px as the drop began.
- **Depth reordered things that touched.** Layers at the same z were drawn in the order their tracks were written, not the order of the scene.
- **Pops were invisible until someone watched.** A fill set without a duration (04's picture band), a fade with an
  `out` ease (10's sky: 15 % of the change in its first frame), a card appearing in depth (06): each is one frame,
  easy to miss on a contact sheet.

## Engine changes

- **`cursor.hold(target, ms)`**: for that span the cursor goes wherever the node goes (a morph, a lift, the
  camera), keeping the offset it had when it took hold, and it's let go where the node took it.
- **Hand-offs keep their speed.** A move that takes over a running one leaves at that move's speed (a Hermite term
  on top of its ease), and a camera hand-off starts from what was on screen.
- **The cursor aims where things are drawn**: `move` and `click` add the target's (and its ancestors')
  translation, at the moment the cursor arrives.
- **Morphs start where things are drawn**: the partner's translation is carried into the destination's first box.
- **A jank report on every MP4**: the frames that change at least four times more than the frames around them
  (ffmpeg's scene score), as `jank` in the export report. It found every pop above.

## Per film

- **01** Covers are photographs (the sea at dusk, a greenhouse); the room takes their colours. The new cover now
  fades in over the old one instead of both fading at once, so there's no dip. Jank: none.
- **02** Unchanged picture (a map is drawn by nature); it gains the smoother camera hand-offs.
- **03** Every pin is a photograph: interiors, lamps, candles, lights. The camera hand-off between the two fits
  jumped (the raw-track bug); now continuous. Jank: none (was one).
- **04** The picture Ren drops in is a photograph that fades and settles in (it was a grey band that popped); the
  sun and hills became two labels. Mika now grabs the rectangle's corner and the corner stays under the arrow
  (same start, length and ease as the relayout). Jank: one small score, the selection fading.
- **05** A thousand photographs, ten per season, as small copies; the opening memory and the birthday are full
  size. Jank: a few low scores from tiny tiles shimmering under a fast pull; nothing pops.
- **06** Rethought for photographs (depth, final render): the listing's photo turns out to be a stack of four; the
  camera swings round them and the top ones lift off one by one (the cabin, the stove, the room, the night sky).
  The jank report caught a 0.34 jump at 4.6 s: before the stack parts all four photos sit at z 0, and the depth
  renderer drew equal-z layers in track order, so the bottom photo showed until they separated. Equal z now keeps
  the scene's paint order, as the flat render does.
- **07** The cursor holds the heading from the moment it reaches it, while it floats and while it's carried; it
  waits for the fado item to land before going to it, and holds it up the list. The picture block is a photograph.
- **08** The artwork is a photograph (light trails). No changes to the motion.
- **09** The fingertip holds the tile from pick-up to drop, and the drop starts where the tile is (it snapped back
  150 px before). Jank: one low score, the sheet arriving.
- **10** The sky's fade was an `out` ease: a flash in its first frame. Now `inOut`, longer. Jank: none (was one).
- **11** The cursor holds the card through the lift and the whole trip (it arced away mid-move). Two covers are
  photographs.
- **12** The post is a photograph (lemon trees under shuttered windows); the likes line is aligned with the rest.

**Still open:** a beat grid; blend modes; extrusion; per-cursor holds for named cursors (04 matches eases by hand);
a jank check that names the node that popped, not just the time.

# The open list, closed

Everything both lists above left open, built after the re-shoot. The twelve films were not touched (02, 04 and 12 were re-shot
afterwards, below). `examples/toolkit.ts` uses
all of it in ten seconds; tests are in `test/toolkit.test.ts`; `docs/api.md` has the reference.

- **Beat grid:** `grid(bpm)` gives times, lengths and repeats to cues and sounds alike (the one 04 and 08 each wrote by hand).
- **Named cursors** take `cursor.hold(…, { who })`, have their own `ease`, and are drawn in depth films.
- **Blend:** `screen` (light) and `multiply` (shade) on any node. There is no plain "add": resvg can't draw it.
- **Centre-anchored resizes:** `anchor: 'center'` on `set` and in states.
- **Solids:** `extrude` on a rect or path (02's buildings, 12's heart): real walls, one shadow.
- **Raised aim:** `camera.fit(t, { raised: true })` keeps a lifted target centred through an orbit.
- **Checks:** the jank report names the nodes that popped; `morph-source` warns about cues aimed at the side of a morph that isn't drawn.

**Found on the way**
- The new warning fires three times in 09: the lifted tile's settle (`tx`, `ty`, `scale`) is aimed at the word bank's tile, which the
  morph has already replaced, so those three cues do nothing. The picture is unaffected.
- The depth renderer reused a stale overlay when only something early in it changed; named cursors would have frozen.

# 02, 04 and 12 again, with the new tools

- **02** Every building is a solid (`extrude`) of one of three heights, and they rise outward from the pin as the camera tilts.
  The camera now tilts from the south, so roofs lean away and walls face us (the old tilt looked from the north, which flat
  layers hid). Buildings on the near side of the route stay low, so the blue line is never covered. The camera aims at the
  raised cup.
- **04** The cursors are the engine's named ones, each with its own ease. Mika holds the rectangle's corner, pulls the real radius handle and draws the
  button out; Ren and Mika each drop a label on the photograph and carry it to its place. Picture and music share one `grid(100)`.
- **12** The heart is one solid path instead of eight slices, with one shadow; its walls turn red with its face. The camera aims
  at the lifted heart (`raised`), so the hand-tuned offset is gone.

**Found on the way**
- Named cursors were visible from the first frame when their first cue was a `show`; they now stay hidden until it.
- A town of 190 solids was slow to draw. Planes without text no longer load the fonts, layers outside the picture are skipped,
  a solid's face keeps its texture as it rises, and its shadow is drawn at one texel per px. A close-up still went from over 40 s to 11 s.
