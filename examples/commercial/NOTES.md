# The Life Inside: verification notes

38 s, 1920×1080, 30 fps, H.264 + AAC stereo 48 kHz. Made with JellyBean: `examples/commercial/life-inside.ts` is the whole film, picture and sound.

```bash
pnpm export examples/commercial/life-inside.ts --mp4 --depth --fps 30 --out out/life-inside   # final (WebGL depth, ~13 min)
pnpm export examples/commercial/life-inside.ts --sheet 32 --out out/li                        # flat preview + audio.wav, seconds
```

Branch `commercial` merges `embed`, `webgl-spike` and `design-tool`, then adds audio. Nothing is pushed.

## Beat by beat: script vs. what the engine does

| Beat | As written | What the film does | Status |
|---|---|---|---|
| 00:00–05 Artifact | Still interface on warm ivory, held | Nothing moves for 4.5 s; "You designed an experience." fades in by word. Silent. | As written |
| 00:05–09 Escape | Element anticipates, breaks out, camera follows, depth revealed | The coral dot squashes (380 ms), leaps past the frame's top-right edge with a tap; the camera follows it out (zoom 1.7), then orbits (yaw −30°, pitch 16°) as the rows, header, button and dot lift onto separate planes. "Not a picture of one." | As written (WebGL depth renderer) |
| 00:09–20 Performance | Choreographed, each action motivates the next, identity kept | Each dot landing checks a row (the check fills, the bar grows a third); the full bar sends it to the title, which backspaces and retypes "All clear, Ada."; the rows close into one card; the dot rides down and presses the button. On a 120 BPM grid. No copy. | As written |
| 00:20–27 Secret | Freeze, real source enters, one instruction changes, same actors move differently | Score stops, picture holds. The panel shows lines read from the film's own file at compile time (`// #before` block). `'stack'` is selected, deleted and `'spread'` typed; the edited block (`// #after`) runs next: the same rows stand up as tiles. "Every move. Yours." | As written, one caveat below |
| 00:27–33 Possibility | New homes: landscape, portrait, website, presentation; recompose, no device mockups | Inside the 16:9 frame: the frame reshapes to portrait, a web page (browser bar, `ada.today`), then a slide (title left, tasks right, "04 — Today"). Content re-lays out each time; the dot rides along. | Workaround (below) |
| 00:33–38 Signature | Ivory end frame, coral final gesture, copy, hold | The frame steps back; the dot arcs across and lands as the full stop of "JellyBean." with a bell. Tagline, `npm i shapes-jellybean`, `shapeslab.dev/jellybean`. Fully set by 35.9 s, held 2.1 s. | As written |

**Caveats**
- *Secret:* the shown lines are real and run, but both versions are compiled into one timeline. The MP4 does not re-run the script live (the browser player's `set()` can, for params).
- *Possibility:* a film cannot change its output aspect mid-film (layout variants are whole-film renders), so the contexts are staged inside the 16:9 frame. A full portrait render of the film is possible but not made.

## Sound

New engine feature (`src/audio.ts`, `test/audio.test.ts`):
- `sound` on any cue fires at its moment of impact: a click's press, each typed key (spaces are silent), each revealed word, else the cue's start. `sound(...)` is a zero-time cue; `beat(step, 'x..x', s)` is a rhythm helper.
- 11 voices (tick, tap, pop, thock, pluck, bell, kick, hat, sub, pad, swell) synthesized from math and a seeded PRNG, plus a Schroeder reverb and a tanh soft clip. No samples, so it's original by construction.
- Same source → byte-identical PCM (tested). The audio is muxed into MP4 (AAC), WebM (Opus) and MOV (PCM). The depth MP4 gets it too. The CLI also writes `audio.wav`.
- Not done: sound in the browser player (it stays silent).

The score: dot landings are the kick and carry pitched plucks (A minor pentatonic). Hats come in at 9.25 s, kick and sub at 12 s, a plucked arpeggio at 16 s. It stops at 19.5 s and stays silent through the freeze. After the edit it changes to threes at 23.5 s. It resolves on an A-major pad under the bell.

## Review evidence

- **Compile:** 0 diagnostics, 38000 ms (`test/commercial.test.ts`). That test also checks that both versions of the revealed move run (15.0 s and 23.5 s), that there is no sound before 4.5 s, and that there is none from 19.5 to 20.6 s.
- **Contact sheets:** a flat sheet at 32 cue points, plus a 2 fps sheet decoded from the final MP4 (`out/life-inside/sheet-*.png`). Depth frames were checked at 5.6, 7.0, 8.05 and 9.5 s.
- **Fixed after review:**
  - The cursor was visible.
  - The avatar slid onto the retyped title.
  - `type()` showed the new text before it was typed (worked around with paired nodes).
  - The dot floated beside relayouts (it now rides them).
  - The caption collided with a lifted layer in depth.
  - The code panel faded in over the moving frame.
  - The end name ghosted through the fading frame.
  - The final hold was too short.
- **Audio:** integrated loudness −15.2 LUFS, true peak −1.0 dBFS (ffmpeg ebur128). The waveform and spectrogram were checked against the beats. First pass: the sub bass masked the object sounds, so I lowered it and added drive.
- **Reduced size (400 px):** the story and the captions read; the row labels don't. The source reveal needs full size.
- **Muted:** the captions and the visible actions carry the story without sound.
- **Not possible for me:** I can't watch or listen in real time. Real-time review is frame sampling plus audio analysis, so a person should watch and listen once.

## Known limits / follow-ups
- Inter is the only bundled face. The code is set in Inter, not a monospace. A monospace (e.g. JetBrains Mono, OFL) would need a download.
- Depth render: ~670 ms/frame (4 SwiftShader pages), so ~13 min for the film.
- Engine changes on this branch: audio, and `set('camera', …)` to drive the camera by hand.
- `type()` replaces a node's text from time 0, so text that is retyped shows the new string early. The film works around it with a second node. A real fix belongs in the engine.
